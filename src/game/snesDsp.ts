/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Super Nintendo S-SMP / S-DSP (SPC700) Inspired MIDI Synthesizer Engine
 *
 * Emulates the signature hardware characteristics of SNES game soundtracks:
 * 1. BRR-style Gaussian-smoothed Fourier wavetables (PeriodicWave bank) across 24 instrument presets
 * 2. Authentic 2-operator FM chimes/bells/tines & formant-filtered choir/brass/strings
 * 3. Delayed LFO vibrato (triggered organically + MIDI CC 1 Modulation)
 * 4. Stereo cross-feedback FIR-style S-DSP Echo Delay matrix + subtle analog DAC warmth
 * 5. Multi-partial SPC700-style Channel 9 percussion synthesis (kick, gated snare, clap, metallic hats/cymbals, bongos, cowbell)
 */

export type SnesEchoMode = 'off' | 'classic' | 'cavern' | 'orchestral';

export type SnesInstrumentPreset =
  | 'grand_piano'
  | 'electric_piano'
  | 'harpsichord_clav'
  | 'chromatic_bell'
  | 'drawbar_organ'
  | 'acoustic_guitar'
  | 'clean_guitar'
  | 'overdrive_guitar'
  | 'finger_bass'
  | 'slap_bass'
  | 'synth_bass'
  | 'strings_ensemble'
  | 'pizzicato'
  | 'orchestral_harp'
  | 'timpani'
  | 'choir_pad'
  | 'orchestra_hit'
  | 'brass_section'
  | 'sax_reed'
  | 'flute_ocarina'
  | 'pulse_lead_25'
  | 'pulse_lead_12'
  | 'saw_lead'
  | 'fantasia_pad'
  | 'ethnic_pluck'
  | 'steel_perc'
  | 'fx_synth';

export type SnesWavetableId =
  | 'pulse50'
  | 'pulse25'
  | 'pulse12'
  | 'warmSaw'
  | 'snesPiano'
  | 'snesHarpsi'
  | 'snesOrgan'
  | 'snesGuitar'
  | 'snesBass'
  | 'snesStrings'
  | 'snesBrass'
  | 'snesReed'
  | 'snesFlute'
  | 'snesChoir'
  | 'snesEthnic'
  | 'metallicHat';

export interface SnesInstrumentSpec {
  preset: SnesInstrumentPreset;
  waveId: SnesWavetableId;
  subWaveId?: SnesWavetableId;
  baseAmp: number;
  attackSec: number;
  decaySec: number;
  sustainLevel: number;
  releaseSec: number;
  filterMult: number;
  filterMinHz: number;
  filterMaxHz: number;
  filterQ: number;
  filterDecayMult: number;
  detuneCents: number;
  subMix: number;
  subOctaveMult: number;
  echoSend: number;
  vibratoDepthCents: number;
  vibratoDelaySec: number;
  vibratoRateHz: number;
  fmRatio?: number;
  fmIndexHz?: number;
  fmDecaySec?: number;
  fmShimmerRatio?: number;
  fmShimmerIndexHz?: number;
  breathNoiseAmp?: number;
  overdrive?: boolean;
  pitchDropRatio?: number;
  pitchDropSec?: number;
  chorusSend?: number;
  stereoWidth?: number;
  subWeight?: number;
  formantHz?: number;
}

export function classifySnesInstrument(
  program: number | undefined,
  role: 0 | 1 | 2 | 3
): SnesInstrumentPreset {
  if (typeof program === 'number' && Number.isFinite(program) && program >= 0) {
    const p = Math.max(0, Math.min(127, Math.round(program)));
    if (p <= 3) return 'grand_piano';
    if (p <= 5) return 'electric_piano';
    if (p <= 7) return 'harpsichord_clav';
    if (p <= 15) return 'chromatic_bell';
    if (p <= 23) return 'drawbar_organ';
    if (p <= 25) return 'acoustic_guitar';
    if (p <= 28) return 'clean_guitar';
    if (p <= 31) return 'overdrive_guitar';
    if (p <= 35) return 'finger_bass';
    if (p <= 37) return 'slap_bass';
    if (p <= 39) return 'synth_bass';
    if (p <= 44) return 'strings_ensemble';
    if (p === 45) return 'pizzicato';
    if (p === 46) return 'orchestral_harp';
    if (p === 47) return 'timpani';
    if (p <= 51) return 'strings_ensemble';
    if (p <= 54) return 'choir_pad';
    if (p === 55) return 'orchestra_hit';
    if (p <= 63) return 'brass_section';
    if (p <= 71) return 'sax_reed';
    if (p <= 79) return 'flute_ocarina';
    if (p === 80) return 'pulse_lead_25';
    if (p === 81) return 'saw_lead';
    if (p === 82 || p === 83) return 'pulse_lead_12';
    if (p <= 87) return 'saw_lead';
    if (p <= 95) return 'fantasia_pad';
    if (p <= 103) return 'fx_synth';
    if (p <= 111) return 'ethnic_pluck';
    if (p <= 119) return 'steel_perc';
    return 'fx_synth';
  }
  if (role === 1) return 'synth_bass';
  if (role === 2) return 'strings_ensemble';
  return 'pulse_lead_25';
}

export function getSnesInstrumentSpec(preset: SnesInstrumentPreset): SnesInstrumentSpec {
  switch (preset) {
    case 'grand_piano':
      return {
        preset,
        waveId: 'snesPiano',
        subWaveId: 'snesFlute',
        baseAmp: 0.22,
        attackSec: 0.004,
        decaySec: 0.52,
        sustainLevel: 0.36,
        releaseSec: 0.11,
        filterMult: 5.8,
        filterMinHz: 440,
        filterMaxHz: 8400,
        filterQ: 0.75,
        filterDecayMult: 0.36,
        detuneCents: 4,
        subMix: 0.32,
        subOctaveMult: 2,
        echoSend: 0.44,
        chorusSend: 0.28,
        stereoWidth: 0.22,
        subWeight: 0.18,
        vibratoDepthCents: 0,
        vibratoDelaySec: 0.2,
        vibratoRateHz: 5,
      };
    case 'electric_piano':
      return {
        preset,
        waveId: 'snesFlute',
        subWaveId: 'snesPiano',
        baseAmp: 0.21,
        attackSec: 0.004,
        decaySec: 0.45,
        sustainLevel: 0.42,
        releaseSec: 0.12,
        filterMult: 5.8,
        filterMinHz: 520,
        filterMaxHz: 8000,
        filterQ: 0.65,
        filterDecayMult: 0.46,
        detuneCents: 5,
        subMix: 0.38,
        subOctaveMult: 1,
        echoSend: 0.56,
        chorusSend: 0.68,
        stereoWidth: 0.42,
        vibratoDepthCents: 5,
        vibratoDelaySec: 0.12,
        vibratoRateHz: 5.2,
        fmRatio: 7,
        fmIndexHz: 460,
        fmDecaySec: 0.095,
        fmShimmerRatio: 14,
        fmShimmerIndexHz: 180,
      };
    case 'harpsichord_clav':
      return {
        preset,
        waveId: 'snesHarpsi',
        baseAmp: 0.18,
        attackSec: 0.003,
        decaySec: 0.3,
        sustainLevel: 0.25,
        releaseSec: 0.06,
        filterMult: 6.8,
        filterMinHz: 620,
        filterMaxHz: 9200,
        filterQ: 1.5,
        filterDecayMult: 0.4,
        detuneCents: 3,
        subMix: 0,
        subOctaveMult: 1,
        echoSend: 0.4,
        chorusSend: 0.22,
        vibratoDepthCents: 0,
        vibratoDelaySec: 0.2,
        vibratoRateHz: 5,
      };
    case 'chromatic_bell':
      return {
        preset,
        waveId: 'snesFlute',
        subWaveId: 'snesPiano',
        baseAmp: 0.2,
        attackSec: 0.003,
        decaySec: 0.56,
        sustainLevel: 0.24,
        releaseSec: 0.14,
        filterMult: 7.5,
        filterMinHz: 720,
        filterMaxHz: 9800,
        filterQ: 0.85,
        filterDecayMult: 0.52,
        detuneCents: 3,
        subMix: 0.28,
        subOctaveMult: 2,
        echoSend: 0.7,
        chorusSend: 0.55,
        stereoWidth: 0.38,
        vibratoDepthCents: 4,
        vibratoDelaySec: 0.14,
        vibratoRateHz: 5.6,
        fmRatio: 3.5,
        fmIndexHz: 720,
        fmDecaySec: 0.15,
        fmShimmerRatio: 7.02,
        fmShimmerIndexHz: 290,
      };
    case 'drawbar_organ':
      return {
        preset,
        waveId: 'snesOrgan',
        subWaveId: 'pulse50',
        baseAmp: 0.17,
        attackSec: 0.007,
        decaySec: 0.12,
        sustainLevel: 0.86,
        releaseSec: 0.06,
        filterMult: 5.0,
        filterMinHz: 540,
        filterMaxHz: 7000,
        filterQ: 0.95,
        filterDecayMult: 0.85,
        detuneCents: 7,
        subMix: 0.26,
        subOctaveMult: 1,
        echoSend: 0.46,
        chorusSend: 0.62,
        stereoWidth: 0.44,
        vibratoDepthCents: 8,
        vibratoDelaySec: 0.07,
        vibratoRateHz: 6.2,
      };
    case 'acoustic_guitar':
      return {
        preset,
        waveId: 'snesGuitar',
        subWaveId: 'snesPiano',
        baseAmp: 0.19,
        attackSec: 0.003,
        decaySec: 0.36,
        sustainLevel: 0.26,
        releaseSec: 0.07,
        filterMult: 5.8,
        filterMinHz: 400,
        filterMaxHz: 7400,
        filterQ: 1.1,
        filterDecayMult: 0.34,
        detuneCents: 4,
        subMix: 0.25,
        subOctaveMult: 1,
        echoSend: 0.5,
        vibratoDepthCents: 3,
        vibratoDelaySec: 0.16,
        vibratoRateHz: 5.2,
      };
    case 'clean_guitar':
      return {
        preset,
        waveId: 'snesGuitar',
        subWaveId: 'pulse25',
        baseAmp: 0.18,
        attackSec: 0.004,
        decaySec: 0.38,
        sustainLevel: 0.45,
        releaseSec: 0.08,
        filterMult: 5.0,
        filterMinHz: 460,
        filterMaxHz: 6800,
        filterQ: 1.3,
        filterDecayMult: 0.44,
        detuneCents: 5,
        subMix: 0.22,
        subOctaveMult: 1,
        echoSend: 0.55,
        vibratoDepthCents: 6,
        vibratoDelaySec: 0.14,
        vibratoRateHz: 5.4,
      };
    case 'overdrive_guitar':
      return {
        preset,
        waveId: 'snesBrass',
        subWaveId: 'warmSaw',
        baseAmp: 0.18,
        attackSec: 0.004,
        decaySec: 0.24,
        sustainLevel: 0.8,
        releaseSec: 0.08,
        filterMult: 5.1,
        filterMinHz: 640,
        filterMaxHz: 6600,
        filterQ: 1.9,
        filterDecayMult: 0.66,
        detuneCents: 9,
        subMix: 0.5,
        subOctaveMult: 1,
        echoSend: 0.44,
        chorusSend: 0.42,
        stereoWidth: 0.36,
        formantHz: 1450,
        vibratoDepthCents: 11,
        vibratoDelaySec: 0.1,
        vibratoRateHz: 5.8,
        overdrive: true,
      };
    case 'finger_bass':
      return {
        preset,
        waveId: 'snesBass',
        subWaveId: 'snesFlute',
        baseAmp: 0.3,
        attackSec: 0.004,
        decaySec: 0.24,
        sustainLevel: 0.7,
        releaseSec: 0.055,
        filterMult: 4.4,
        filterMinHz: 215,
        filterMaxHz: 3600,
        filterQ: 1.45,
        filterDecayMult: 0.36,
        detuneCents: 0,
        subMix: 0.58,
        subOctaveMult: 1,
        echoSend: 0.06,
        subWeight: 0.32,
        vibratoDepthCents: 0,
        vibratoDelaySec: 0.25,
        vibratoRateHz: 4.5,
      };
    case 'slap_bass':
      return {
        preset,
        waveId: 'snesBass',
        subWaveId: 'pulse25',
        baseAmp: 0.29,
        attackSec: 0.003,
        decaySec: 0.19,
        sustainLevel: 0.58,
        releaseSec: 0.05,
        filterMult: 6.0,
        filterMinHz: 270,
        filterMaxHz: 4900,
        filterQ: 2.3,
        filterDecayMult: 0.28,
        detuneCents: 2,
        subMix: 0.42,
        subOctaveMult: 1,
        echoSend: 0.1,
        subWeight: 0.28,
        vibratoDepthCents: 0,
        vibratoDelaySec: 0.25,
        vibratoRateHz: 4.5,
      };
    case 'synth_bass':
      return {
        preset,
        waveId: 'snesBass',
        subWaveId: 'warmSaw',
        baseAmp: 0.29,
        attackSec: 0.003,
        decaySec: 0.21,
        sustainLevel: 0.74,
        releaseSec: 0.055,
        filterMult: 5.2,
        filterMinHz: 225,
        filterMaxHz: 4400,
        filterQ: 2.6,
        filterDecayMult: 0.32,
        detuneCents: 5,
        subMix: 0.48,
        subOctaveMult: 1,
        echoSend: 0.08,
        subWeight: 0.36,
        vibratoDepthCents: 0,
        vibratoDelaySec: 0.25,
        vibratoRateHz: 4.5,
      };
    case 'strings_ensemble':
      return {
        preset,
        waveId: 'snesStrings',
        subWaveId: 'warmSaw',
        baseAmp: 0.14,
        attackSec: 0.04,
        decaySec: 0.18,
        sustainLevel: 0.86,
        releaseSec: 0.16,
        filterMult: 4.4,
        filterMinHz: 500,
        filterMaxHz: 4800,
        filterQ: 0.7,
        filterDecayMult: 0.85,
        detuneCents: 11,
        subMix: 0.58,
        subOctaveMult: 1,
        echoSend: 0.68,
        chorusSend: 0.82,
        stereoWidth: 0.65,
        formantHz: 1150,
        vibratoDepthCents: 11,
        vibratoDelaySec: 0.085,
        vibratoRateHz: 5.4,
      };
    case 'pizzicato':
      return {
        preset,
        waveId: 'snesStrings',
        baseAmp: 0.2,
        attackSec: 0.003,
        decaySec: 0.16,
        sustainLevel: 0.12,
        releaseSec: 0.05,
        filterMult: 4.8,
        filterMinHz: 380,
        filterMaxHz: 5200,
        filterQ: 1.0,
        filterDecayMult: 0.35,
        detuneCents: 3,
        subMix: 0,
        subOctaveMult: 1,
        echoSend: 0.45,
        vibratoDepthCents: 0,
        vibratoDelaySec: 0.2,
        vibratoRateHz: 5,
      };
    case 'orchestral_harp':
      return {
        preset,
        waveId: 'snesGuitar',
        subWaveId: 'snesFlute',
        baseAmp: 0.18,
        attackSec: 0.004,
        decaySec: 0.45,
        sustainLevel: 0.25,
        releaseSec: 0.12,
        filterMult: 6.0,
        filterMinHz: 480,
        filterMaxHz: 7600,
        filterQ: 0.7,
        filterDecayMult: 0.4,
        detuneCents: 2,
        subMix: 0.3,
        subOctaveMult: 2,
        echoSend: 0.72,
        vibratoDepthCents: 0,
        vibratoDelaySec: 0.2,
        vibratoRateHz: 5,
      };
    case 'timpani':
      return {
        preset,
        waveId: 'snesBass',
        baseAmp: 0.28,
        attackSec: 0.004,
        decaySec: 0.34,
        sustainLevel: 0.22,
        releaseSec: 0.08,
        filterMult: 3.0,
        filterMinHz: 140,
        filterMaxHz: 1200,
        filterQ: 1.2,
        filterDecayMult: 0.3,
        detuneCents: 0,
        subMix: 0,
        subOctaveMult: 1,
        echoSend: 0.48,
        vibratoDepthCents: 0,
        vibratoDelaySec: 0.2,
        vibratoRateHz: 5,
        pitchDropRatio: 1.32,
        pitchDropSec: 0.075,
        breathNoiseAmp: 0.05,
      };
    case 'choir_pad':
      return {
        preset,
        waveId: 'snesChoir',
        subWaveId: 'snesStrings',
        baseAmp: 0.15,
        attackSec: 0.045,
        decaySec: 0.22,
        sustainLevel: 0.86,
        releaseSec: 0.18,
        filterMult: 4.0,
        filterMinHz: 520,
        filterMaxHz: 3900,
        filterQ: 2.2,
        filterDecayMult: 0.9,
        detuneCents: 10,
        subMix: 0.46,
        subOctaveMult: 1,
        echoSend: 0.8,
        chorusSend: 0.86,
        stereoWidth: 0.72,
        formantHz: 920,
        vibratoDepthCents: 12,
        vibratoDelaySec: 0.08,
        vibratoRateHz: 5.2,
      };
    case 'orchestra_hit':
      return {
        preset,
        waveId: 'snesBrass',
        subWaveId: 'snesStrings',
        baseAmp: 0.23,
        attackSec: 0.004,
        decaySec: 0.3,
        sustainLevel: 0.34,
        releaseSec: 0.09,
        filterMult: 6.4,
        filterMinHz: 600,
        filterMaxHz: 8800,
        filterQ: 1.25,
        filterDecayMult: 0.38,
        detuneCents: 13,
        subMix: 0.68,
        subOctaveMult: 2,
        echoSend: 0.74,
        chorusSend: 0.56,
        stereoWidth: 0.5,
        subWeight: 0.34,
        vibratoDepthCents: 0,
        vibratoDelaySec: 0.2,
        vibratoRateHz: 5,
        breathNoiseAmp: 0.1,
      };
    case 'brass_section':
      return {
        preset,
        waveId: 'snesBrass',
        subWaveId: 'warmSaw',
        baseAmp: 0.19,
        attackSec: 0.016,
        decaySec: 0.17,
        sustainLevel: 0.82,
        releaseSec: 0.08,
        filterMult: 5.0,
        filterMinHz: 440,
        filterMaxHz: 6800,
        filterQ: 1.35,
        filterDecayMult: 0.64,
        detuneCents: 8,
        subMix: 0.48,
        subOctaveMult: 1,
        echoSend: 0.54,
        chorusSend: 0.5,
        stereoWidth: 0.48,
        formantHz: 1280,
        subWeight: 0.2,
        vibratoDepthCents: 8,
        vibratoDelaySec: 0.11,
        vibratoRateHz: 5.4,
      };
    case 'sax_reed':
      return {
        preset,
        waveId: 'snesReed',
        subWaveId: 'snesFlute',
        baseAmp: 0.19,
        attackSec: 0.014,
        decaySec: 0.15,
        sustainLevel: 0.84,
        releaseSec: 0.07,
        filterMult: 4.7,
        filterMinHz: 490,
        filterMaxHz: 6100,
        filterQ: 1.55,
        filterDecayMult: 0.65,
        detuneCents: 4,
        subMix: 0.34,
        subOctaveMult: 1,
        echoSend: 0.5,
        chorusSend: 0.36,
        formantHz: 1120,
        vibratoDepthCents: 11,
        vibratoDelaySec: 0.09,
        vibratoRateHz: 5.7,
        breathNoiseAmp: 0.04,
      };
    case 'flute_ocarina':
      return {
        preset,
        waveId: 'snesFlute',
        subWaveId: 'pulse50',
        baseAmp: 0.21,
        attackSec: 0.017,
        decaySec: 0.12,
        sustainLevel: 0.87,
        releaseSec: 0.09,
        filterMult: 4.4,
        filterMinHz: 600,
        filterMaxHz: 6600,
        filterQ: 0.65,
        filterDecayMult: 0.8,
        detuneCents: 3,
        subMix: 0.2,
        subOctaveMult: 1,
        echoSend: 0.66,
        chorusSend: 0.34,
        vibratoDepthCents: 12,
        vibratoDelaySec: 0.085,
        vibratoRateHz: 5.5,
        breathNoiseAmp: 0.06,
      };
    case 'pulse_lead_12':
      return {
        preset,
        waveId: 'pulse12',
        subWaveId: 'pulse50',
        baseAmp: 0.18,
        attackSec: 0.005,
        decaySec: 0.14,
        sustainLevel: 0.83,
        releaseSec: 0.065,
        filterMult: 5.4,
        filterMinHz: 540,
        filterMaxHz: 7500,
        filterQ: 1.25,
        filterDecayMult: 0.68,
        detuneCents: 7,
        subMix: 0.36,
        subOctaveMult: 1,
        echoSend: 0.48,
        chorusSend: 0.44,
        stereoWidth: 0.34,
        vibratoDepthCents: 9,
        vibratoDelaySec: 0.1,
        vibratoRateHz: 5.6,
      };
    case 'saw_lead':
      return {
        preset,
        waveId: 'warmSaw',
        subWaveId: 'pulse25',
        baseAmp: 0.18,
        attackSec: 0.006,
        decaySec: 0.16,
        sustainLevel: 0.83,
        releaseSec: 0.065,
        filterMult: 5.2,
        filterMinHz: 560,
        filterMaxHz: 7400,
        filterQ: 1.55,
        filterDecayMult: 0.6,
        detuneCents: 9,
        subMix: 0.48,
        subOctaveMult: 1,
        echoSend: 0.5,
        chorusSend: 0.48,
        stereoWidth: 0.38,
        vibratoDepthCents: 10,
        vibratoDelaySec: 0.095,
        vibratoRateHz: 5.6,
      };
    case 'fantasia_pad':
      return {
        preset,
        waveId: 'snesChoir',
        subWaveId: 'snesStrings',
        baseAmp: 0.16,
        attackSec: 0.022,
        decaySec: 0.3,
        sustainLevel: 0.8,
        releaseSec: 0.16,
        filterMult: 5.8,
        filterMinHz: 560,
        filterMaxHz: 7200,
        filterQ: 1.05,
        filterDecayMult: 0.55,
        detuneCents: 10,
        subMix: 0.5,
        subOctaveMult: 2,
        echoSend: 0.82,
        chorusSend: 0.88,
        stereoWidth: 0.72,
        vibratoDepthCents: 9,
        vibratoDelaySec: 0.09,
        vibratoRateHz: 5.1,
        fmRatio: 4,
        fmIndexHz: 350,
        fmDecaySec: 0.13,
        fmShimmerRatio: 8,
        fmShimmerIndexHz: 150,
      };
    case 'ethnic_pluck':
      return {
        preset,
        waveId: 'snesEthnic',
        subWaveId: 'snesGuitar',
        baseAmp: 0.18,
        attackSec: 0.003,
        decaySec: 0.28,
        sustainLevel: 0.24,
        releaseSec: 0.06,
        filterMult: 6.4,
        filterMinHz: 550,
        filterMaxHz: 8000,
        filterQ: 2.0,
        filterDecayMult: 0.38,
        detuneCents: 4,
        subMix: 0.28,
        subOctaveMult: 1,
        echoSend: 0.56,
        vibratoDepthCents: 6,
        vibratoDelaySec: 0.12,
        vibratoRateHz: 5.5,
      };
    case 'steel_perc':
      return {
        preset,
        waveId: 'snesFlute',
        baseAmp: 0.2,
        attackSec: 0.003,
        decaySec: 0.3,
        sustainLevel: 0.24,
        releaseSec: 0.08,
        filterMult: 6.2,
        filterMinHz: 520,
        filterMaxHz: 7800,
        filterQ: 1.2,
        filterDecayMult: 0.42,
        detuneCents: 3,
        subMix: 0,
        subOctaveMult: 1,
        echoSend: 0.58,
        vibratoDepthCents: 0,
        vibratoDelaySec: 0.2,
        vibratoRateHz: 5,
        fmRatio: 2.41,
        fmIndexHz: 490,
        fmDecaySec: 0.11,
      };
    case 'fx_synth':
      return {
        preset,
        waveId: 'snesChoir',
        subWaveId: 'pulse12',
        baseAmp: 0.16,
        attackSec: 0.01,
        decaySec: 0.34,
        sustainLevel: 0.6,
        releaseSec: 0.12,
        filterMult: 5.8,
        filterMinHz: 500,
        filterMaxHz: 7600,
        filterQ: 1.9,
        filterDecayMult: 0.5,
        detuneCents: 11,
        subMix: 0.44,
        subOctaveMult: 2,
        echoSend: 0.78,
        vibratoDepthCents: 13,
        vibratoDelaySec: 0.06,
        vibratoRateHz: 5.9,
        fmRatio: 3.14,
        fmIndexHz: 380,
        fmDecaySec: 0.16,
      };
    case 'pulse_lead_25':
    default:
      return {
        preset: 'pulse_lead_25',
        waveId: 'pulse25',
        subWaveId: 'warmSaw',
        baseAmp: 0.18,
        attackSec: 0.004,
        decaySec: 0.14,
        sustainLevel: 0.84,
        releaseSec: 0.055,
        filterMult: 5.4,
        filterMinHz: 520,
        filterMaxHz: 7400,
        filterQ: 1.2,
        filterDecayMult: 0.7,
        detuneCents: 6,
        subMix: 0.38,
        subOctaveMult: 1,
        echoSend: 0.45,
        vibratoDepthCents: 9,
        vibratoDelaySec: 0.1,
        vibratoRateHz: 5.6,
      };
  }
}

export class SnesWavetableBank {
  private waves: Map<SnesWavetableId, PeriodicWave> = new Map();
  private ctx: AudioContext;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
  }

  public getWave(id: SnesWavetableId): PeriodicWave | null {
    const existing = this.waves.get(id);
    if (existing) return existing;
    if (typeof this.ctx.createPeriodicWave !== 'function') return null;

    const harmonicCount = 48;
    const real = new Float32Array(harmonicCount + 1);
    const imag = new Float32Array(harmonicCount + 1);

    // Gaussian S-DSP high-partial smoothing prevents digital harshness while preserving crisp 16-bit air
    const gauss = (k: number, strength = 0.0017) => Math.exp(-strength * k * k);

    switch (id) {
      case 'pulse50':
        for (let k = 1; k <= harmonicCount; k += 2) {
          imag[k] = (1 / k) * gauss(k, 0.0016);
        }
        break;
      case 'pulse25':
        for (let k = 1; k <= harmonicCount; k++) {
          imag[k] = (Math.sin(k * Math.PI * 0.25) / k) * gauss(k, 0.0016);
        }
        break;
      case 'pulse12':
        for (let k = 1; k <= harmonicCount; k++) {
          imag[k] = (Math.sin(k * Math.PI * 0.125) / k) * gauss(k, 0.0014);
        }
        break;
      case 'warmSaw':
        for (let k = 1; k <= harmonicCount; k++) {
          imag[k] = (1 / k) * gauss(k, 0.0021);
        }
        break;
      case 'snesPiano':
        for (let k = 1; k <= 36; k++) {
          const decay = 1 / Math.pow(k, 1.32);
          imag[k] = decay * (k === 2 ? 0.88 : k === 3 ? 0.62 : 1) * gauss(k, 0.0028);
        }
        break;
      case 'snesHarpsi':
        for (let k = 1; k <= 40; k++) {
          imag[k] = (1 / Math.pow(k, 0.88)) * (k % 2 === 0 ? 0.74 : 1) * gauss(k, 0.0011);
        }
        break;
      case 'snesOrgan': {
        const drawbars: Record<number, number> = {
          1: 1.0,
          2: 0.8,
          3: 0.56,
          4: 0.68,
          6: 0.36,
          8: 0.44,
          10: 0.22,
          12: 0.18,
          16: 0.12,
        };
        for (const [kStr, amp] of Object.entries(drawbars)) {
          imag[Number(kStr)] = amp;
        }
        break;
      }
      case 'snesGuitar':
        for (let k = 1; k <= 36; k++) {
          imag[k] = (1 / Math.pow(k, 1.15)) * Math.sin(k * Math.PI * 0.3) * gauss(k, 0.0022);
        }
        break;
      case 'snesBass':
        imag[1] = 1.0;
        imag[2] = 0.82;
        imag[3] = 0.54;
        imag[4] = 0.36;
        imag[5] = 0.22;
        imag[6] = 0.14;
        imag[7] = 0.09;
        imag[8] = 0.05;
        break;
      case 'snesStrings':
        for (let k = 1; k <= 36; k++) {
          const form = k <= 5 ? 1.05 : 1 / Math.pow(k - 3, 1.18);
          imag[k] = (1 / k) * form * gauss(k, 0.0031);
        }
        break;
      case 'snesBrass':
        for (let k = 1; k <= 32; k++) {
          const boost = k >= 2 && k <= 7 ? 1.4 : 1.0;
          imag[k] = (boost / Math.pow(k, 0.82)) * gauss(k, 0.0025);
        }
        break;
      case 'snesReed':
        for (let k = 1; k <= 34; k++) {
          const oddWeight = k % 2 === 1 ? 1.0 : 0.36;
          imag[k] = (oddWeight / Math.pow(k, 1.02)) * gauss(k, 0.0023);
        }
        break;
      case 'snesFlute':
        imag[1] = 1.0;
        imag[2] = 0.26;
        imag[3] = 0.12;
        imag[4] = 0.05;
        imag[5] = 0.025;
        break;
      case 'snesChoir': {
        const formants: Record<number, number> = {
          1: 1.0,
          2: 0.68,
          3: 0.45,
          4: 0.58,
          5: 0.38,
          6: 0.2,
          8: 0.24,
          9: 0.16,
          12: 0.08,
        };
        for (const [kStr, amp] of Object.entries(formants)) {
          imag[Number(kStr)] = amp;
        }
        break;
      }
      case 'snesEthnic':
        for (let k = 1; k <= 38; k++) {
          const resonance = k === 3 || k === 5 || k === 7 || k === 9 ? 1.42 : 0.8;
          imag[k] = (resonance / Math.pow(k, 0.92)) * gauss(k, 0.0015);
        }
        break;
      case 'metallicHat': {
        const partials = [3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47];
        for (const k of partials) {
          imag[k] = 0.62;
          real[k] = 0.36;
        }
        break;
      }
    }

    try {
      const wave = this.ctx.createPeriodicWave(real, imag, { disableNormalization: false });
      this.waves.set(id, wave);
      return wave;
    } catch {
      return null;
    }
  }
}

export function createSnesSoftClipCurve(samples = 256, drive = 1.55): Float32Array<ArrayBuffer> {
  const buffer = new ArrayBuffer(samples * Float32Array.BYTES_PER_ELEMENT);
  const curve = new Float32Array(buffer);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    curve[i] = Math.tanh(x * drive) / Math.tanh(drive);
  }
  return curve;
}

export interface SnesDspBusNodes {
  dryInput: GainNode;
  echoSendInput: GainNode;
  chorusSendInput: GainNode;
  setEchoMode: (mode: SnesEchoMode) => void;
  setUltraChorusEnabled: (enabled: boolean) => void;
}

export function buildSnesDspBus(
  ctx: AudioContext,
  musicGain: GainNode,
  initialEchoMode: SnesEchoMode = 'classic'
): SnesDspBusNodes | null {
  try {
    const now = ctx.currentTime;
    const dryInput = ctx.createGain();
    dryInput.gain.setValueAtTime(1.0, now);

    const echoSendInput = ctx.createGain();
    echoSendInput.gain.setValueAtTime(1.0, now);

    const chorusSendInput = ctx.createGain();
    chorusSendInput.gain.setValueAtTime(1.0, now);

    // 1. Dry Mastering Chain: S-DSP Sub Warmth -> Concert Presence EQ -> BRR LP -> Analog Soft-Clip -> Mastering Limiter
    let dryTail: AudioNode = dryInput;

    if (typeof ctx.createBiquadFilter === 'function') {
      const warmShelf = ctx.createBiquadFilter();
      warmShelf.type = 'lowshelf';
      warmShelf.frequency.setValueAtTime(115, now);
      warmShelf.gain.setValueAtTime(3.2, now);
      dryTail.connect(warmShelf);
      dryTail = warmShelf;

      const presencePeak = ctx.createBiquadFilter();
      presencePeak.type = 'peaking';
      presencePeak.frequency.setValueAtTime(3100, now);
      presencePeak.Q.setValueAtTime(0.9, now);
      presencePeak.gain.setValueAtTime(1.8, now);
      dryTail.connect(presencePeak);
      dryTail = presencePeak;

      const gaussianLp = ctx.createBiquadFilter();
      gaussianLp.type = 'lowpass';
      gaussianLp.frequency.setValueAtTime(11800, now);
      gaussianLp.Q.setValueAtTime(0.55, now);
      dryTail.connect(gaussianLp);
      dryTail = gaussianLp;
    }

    if (typeof ctx.createWaveShaper === 'function') {
      const saturator = ctx.createWaveShaper();
      saturator.curve = createSnesSoftClipCurve(256, 1.42);
      saturator.oversample = 'none';
      dryTail.connect(saturator);
      dryTail = saturator;
    }

    if (typeof ctx.createDynamicsCompressor === 'function') {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-14, now);
      comp.knee.setValueAtTime(12, now);
      comp.ratio.setValueAtTime(4.2, now);
      comp.attack.setValueAtTime(0.004, now);
      comp.release.setValueAtTime(0.12, now);
      dryTail.connect(comp);
      dryTail = comp;
    }

    dryTail.connect(musicGain);

    // 2. Dual-LFO Wide Stereo Chorus Matrix (adds lush 16-bit ensemble spread on strings/pads/EP/CC93)
    let chorusReturnGain: GainNode | null = null;
    if (
      typeof ctx.createDelay === 'function' &&
      typeof ctx.createChannelMerger === 'function'
    ) {
      try {
        const chorusDelayL = ctx.createDelay(0.08);
        const chorusDelayR = ctx.createDelay(0.08);
        chorusDelayL.delayTime.setValueAtTime(0.013, now);
        chorusDelayR.delayTime.setValueAtTime(0.020, now);

        const chorusMerger = ctx.createChannelMerger(2);
        chorusReturnGain = ctx.createGain();
        chorusReturnGain.gain.setValueAtTime(0.36, now);

        chorusSendInput.connect(chorusDelayL);
        chorusSendInput.connect(chorusDelayR);
        chorusDelayL.connect(chorusMerger, 0, 0);
        chorusDelayR.connect(chorusMerger, 0, 1);
        chorusMerger.connect(chorusReturnGain);
        chorusReturnGain.connect(musicGain);

        if (typeof ctx.createOscillator === 'function') {
          const lfoL = ctx.createOscillator();
          const lfoR = ctx.createOscillator();
          const lfoGainL = ctx.createGain();
          const lfoGainR = ctx.createGain();
          lfoL.type = 'sine';
          lfoR.type = 'sine';
          lfoL.frequency.setValueAtTime(0.54, now);
          lfoR.frequency.setValueAtTime(0.71, now);
          lfoGainL.gain.setValueAtTime(0.0018, now);
          lfoGainR.gain.setValueAtTime(0.0021, now);
          lfoL.connect(lfoGainL);
          lfoR.connect(lfoGainR);
          lfoGainL.connect(chorusDelayL.delayTime);
          lfoGainR.connect(chorusDelayR.delayTime);
          lfoL.start(now);
          lfoR.start(now);
        }
      } catch {
        // Fallback smoothly if chorus nodes unavailable in test mocks
      }
    }

    // 3. Signature SNES S-DSP Stereo Cross-Feedback Echo Matrix
    let echoWetReturn: GainNode | null = null;
    let delayL: DelayNode | null = null;
    let delayR: DelayNode | null = null;
    let fbCrossLR: GainNode | null = null;
    let fbCrossRL: GainNode | null = null;
    let echoFilterL: BiquadFilterNode | null = null;
    let echoFilterR: BiquadFilterNode | null = null;

    if (
      typeof ctx.createDelay === 'function' &&
      typeof ctx.createChannelSplitter === 'function' &&
      typeof ctx.createChannelMerger === 'function' &&
      typeof ctx.createBiquadFilter === 'function'
    ) {
      const splitter = ctx.createChannelSplitter(2);
      const merger = ctx.createChannelMerger(2);
      delayL = ctx.createDelay(1.0);
      delayR = ctx.createDelay(1.0);
      echoFilterL = ctx.createBiquadFilter();
      echoFilterR = ctx.createBiquadFilter();
      echoFilterL.type = 'lowpass';
      echoFilterR.type = 'lowpass';

      fbCrossLR = ctx.createGain();
      fbCrossRL = ctx.createGain();
      echoWetReturn = ctx.createGain();

      echoSendInput.connect(splitter);
      splitter.connect(delayL, 0);
      splitter.connect(delayR, 1);

      delayL.connect(echoFilterL);
      delayR.connect(echoFilterR);

      // Cross-stereo feedback creates authentic SNES wide stereo echo tail
      echoFilterL.connect(fbCrossLR);
      fbCrossLR.connect(delayR);

      echoFilterR.connect(fbCrossRL);
      fbCrossRL.connect(delayL);

      echoFilterL.connect(merger, 0, 0);
      echoFilterR.connect(merger, 0, 1);
      merger.connect(echoWetReturn);
      echoWetReturn.connect(musicGain);
    }

    let ultraChorusActive = true;
    const syncChorusGain = (mode: SnesEchoMode) => {
      if (!chorusReturnGain) return;
      const t = ctx.currentTime;
      if (!ultraChorusActive || mode === 'off') {
        chorusReturnGain.gain.setValueAtTime(0, t);
      } else if (mode === 'orchestral') {
        chorusReturnGain.gain.setValueAtTime(0.46, t);
      } else {
        chorusReturnGain.gain.setValueAtTime(0.36, t);
      }
    };

    let currentMode: SnesEchoMode = initialEchoMode;
    const applyEchoMode = (mode: SnesEchoMode) => {
      currentMode = mode;
      const t = ctx.currentTime;
      syncChorusGain(mode);
      if (!echoWetReturn || !delayL || !delayR || !fbCrossLR || !fbCrossRL || !echoFilterL || !echoFilterR) {
        return;
      }
      if (mode === 'off') {
        echoWetReturn.gain.setValueAtTime(0, t);
        fbCrossLR.gain.setValueAtTime(0, t);
        fbCrossRL.gain.setValueAtTime(0, t);
      } else if (mode === 'cavern') {
        delayL.delayTime.setValueAtTime(0.225, t);
        delayR.delayTime.setValueAtTime(0.285, t);
        echoFilterL.frequency.setValueAtTime(2450, t);
        echoFilterR.frequency.setValueAtTime(2450, t);
        fbCrossLR.gain.setValueAtTime(0.45, t);
        fbCrossRL.gain.setValueAtTime(0.43, t);
        echoWetReturn.gain.setValueAtTime(0.44, t);
      } else if (mode === 'orchestral') {
        // Lush wide concert hall S-DSP stereo echo with golden-ratio tap spacing
        delayL.delayTime.setValueAtTime(0.242, t);
        delayR.delayTime.setValueAtTime(0.318, t);
        echoFilterL.frequency.setValueAtTime(4150, t);
        echoFilterR.frequency.setValueAtTime(4150, t);
        fbCrossLR.gain.setValueAtTime(0.48, t);
        fbCrossRL.gain.setValueAtTime(0.46, t);
        echoWetReturn.gain.setValueAtTime(0.48, t);
      } else {
        // classic SNES SMW/CT FIR-like warm echo
        delayL.delayTime.setValueAtTime(0.168, t);
        delayR.delayTime.setValueAtTime(0.214, t);
        echoFilterL.frequency.setValueAtTime(3250, t);
        echoFilterR.frequency.setValueAtTime(3250, t);
        fbCrossLR.gain.setValueAtTime(0.32, t);
        fbCrossRL.gain.setValueAtTime(0.30, t);
        echoWetReturn.gain.setValueAtTime(0.34, t);
      }
    };

    applyEchoMode(initialEchoMode);

    return {
      dryInput,
      echoSendInput,
      chorusSendInput,
      setEchoMode: applyEchoMode,
      setUltraChorusEnabled: (enabled: boolean) => {
        ultraChorusActive = enabled;
        syncChorusGain(currentMode);
      },
    };
  } catch {
    return null;
  }
}
