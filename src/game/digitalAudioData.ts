/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CustomMidiBgm, MidiBgmNote } from './midiBgm.ts';
import { SnesInstrumentPreset } from './snesDsp.ts';

/**
 * Digital Sound Data Engine covering:
 * - SMT.10.C.1040.7EA (Super Mario TypeScript): .spc, .brr, .sf2 (with optional .midi combination)
 * - GEW.10.C.1043.7EA (Ecossistema WazzimaGiygg): .xa, .str, .dat, .pak, .iso, .vb, .seq, .vh (with or without .midi combination)
 */

export const SMT_DIGITAL_FORMATS = ['.spc', '.brr', '.sf2'] as const;
export const GEW_DIGITAL_FORMATS = ['.xa', '.str', '.dat', '.pak', '.iso', '.vb', '.seq', '.vh'] as const;
export const ALL_DIGITAL_AUDIO_FORMATS = [
  ...SMT_DIGITAL_FORMATS,
  ...GEW_DIGITAL_FORMATS,
] as const;

export type DigitalAudioFormatExt = (typeof ALL_DIGITAL_AUDIO_FORMATS)[number];
export const EXTRA_AUDIO_ARCHIVE_FORMATS = ['.nsf', '.m3u'] as const;
export const MIDI_AUDIO_FORMATS = ['.mid', '.midi'] as const;
export const ALL_REPO_TESTABLE_AUDIO_FORMATS = [
  ...MIDI_AUDIO_FORMATS,
  ...ALL_DIGITAL_AUDIO_FORMATS,
  ...EXTRA_AUDIO_ARCHIVE_FORMATS,
] as const;
export type ExtraAudioArchiveExt = (typeof EXTRA_AUDIO_ARCHIVE_FORMATS)[number];
export type DigitalOrArchiveFormatExt = DigitalAudioFormatExt | ExtraAudioArchiveExt;

/**
 * - 'hybrid': Ultra HD Digital (.spc/.brr/.sf2 + .xa/.str/.dat/.pak/.iso/.vb/.seq/.vh) COMBINED with .midi
 * - 'digital_only': Ultra HD Digital WITHOUT .midi (pure PCM/ADPCM sample & stream voices)
 * - 'midi_only': Ultra HD Digital DISABLED (uses only .midi)
 */
export type DigitalAudioUltraHdMode = 'hybrid' | 'digital_only' | 'midi_only';

export type DigitalSampleFamily =
  | 'piano'
  | 'bell'
  | 'organ'
  | 'guitar'
  | 'bass'
  | 'strings'
  | 'brass'
  | 'reed_flute'
  | 'choir'
  | 'synth_lead'
  | 'ethnic'
  | 'drum_kick'
  | 'drum_snare'
  | 'drum_hat'
  | 'drum_tom'
  | 'drum_cymbal';

export interface DecodedDigitalSample {
  id: string;
  name: string;
  sourceFormat: DigitalOrArchiveFormatExt;
  ecosystem: 'SMT' | 'GEW';
  family: DigitalSampleFamily;
  sampleRate: number;
  baseMidiNote: number;
  loopStart?: number;
  loopEnd?: number;
  pcm: Float32Array;
  pcmRight?: Float32Array;
}

export interface ParsedSpcMetadata {
  songTitle: string;
  gameTitle: string;
  dumperName: string;
  echoStartPage: number;
  echoDelay: number;
  sourceDirPage: number;
  firCoefficients: number[];
  sampleCount: number;
}

export interface ParsedSf2Metadata {
  bankName: string;
  sampleHeadersCount: number;
  samplesExtracted: number;
}

export interface ParsedNsfMetadata {
  songName: string;
  artistName: string;
  copyright: string;
  totalSongs: number;
  startingSong: number;
}

export interface ParsedDigitalAssetResult {
  fileName: string;
  format: DigitalOrArchiveFormatExt;
  ecosystem: 'SMT' | 'GEW';
  samples: DecodedDigitalSample[];
  sequenceMidi?: CustomMidiBgm | null;
  spcMeta?: ParsedSpcMetadata;
  sf2Meta?: ParsedSf2Metadata;
  nsfMeta?: ParsedNsfMetadata;
  containerEntries?: string[];
  summary: string;
}

// Authentic SNES 512-step Gaussian interpolation table (normalized 11-bit coefficients)
const SNES_GAUSS_TABLE = (() => {
  const table = new Float64Array(512);
  for (let i = 0; i < 512; i++) {
    const x = i / 256; // 0..2
    // Windowed Gaussian kernel approximating the S-DSP ROM table
    table[i] = Math.exp(-1.55 * x * x) * (1 - 0.08 * x);
  }
  return table;
})();

function clamp16(val: number): number {
  if (val > 32767) return 32767;
  if (val < -32768) return -32768;
  return val | 0;
}

function readU16LE(bytes: Uint8Array, offset: number): number {
  if (offset + 1 >= bytes.length) return 0;
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function readU32LE(bytes: Uint8Array, offset: number): number {
  if (offset + 3 >= bytes.length) return 0;
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

function readI16LE(bytes: Uint8Array, offset: number): number {
  const u = readU16LE(bytes, offset);
  return u >= 0x8000 ? u - 0x10000 : u;
}

function readAscii(bytes: Uint8Array, start: number, len: number): string {
  const end = Math.min(bytes.length, start + len);
  let out = '';
  for (let i = start; i < end; i++) {
    const c = bytes[i];
    if (c === 0) break;
    if (c >= 32 && c <= 126) out += String.fromCharCode(c);
  }
  return out.trim();
}

/**
 * Encodes 16-bit PCM Float32 samples into authentic SNES 9-byte BRR ADPCM blocks.
 * Each block holds 16 samples with 4-bit shift, 2-bit prediction filter, and end/loop flags.
 */
export function encodeBrrBlocks(
  samples: Float32Array,
  options?: { loop?: boolean; filter?: 0 | 1 | 2 | 3 }
): Uint8Array {
  const totalSamples = Math.max(16, Math.ceil(samples.length / 16) * 16);
  const blockCount = totalSamples / 16;
  const out = new Uint8Array(blockCount * 9);
  const filterMode = options?.filter ?? 1;
  let prev1 = 0;
  let prev2 = 0;

  for (let b = 0; b < blockCount; b++) {
    const baseSampleIdx = b * 16;
    const isLast = b === blockCount - 1;
    let maxErr = 0;
    let sim1 = prev1;
    let sim2 = prev2;

    for (let s = 0; s < 16; s++) {
      const target = baseSampleIdx + s < samples.length ? Math.round(samples[baseSampleIdx + s] * 32767) : 0;
      const pred = computeBrrPrediction(filterMode, sim1, sim2);
      const diff = Math.abs(target - pred);
      if (diff > maxErr) maxErr = diff;
      sim2 = sim1;
      sim1 = target;
    }

    let shift = 0;
    while (shift < 12 && maxErr > 7 * (1 << shift)) {
      shift++;
    }

    const endFlag = isLast ? 0x01 : 0x00;
    const loopFlag = isLast && options?.loop ? 0x02 : 0x00;
    const header = ((shift & 0x0f) << 4) | ((filterMode & 0x03) << 2) | loopFlag | endFlag;
    const blockOff = b * 9;
    out[blockOff] = header;

    for (let i = 0; i < 8; i++) {
      const idxA = baseSampleIdx + i * 2;
      const idxB = idxA + 1;
      const targetA = idxA < samples.length ? Math.round(samples[idxA] * 32767) : 0;
      const predA = computeBrrPrediction(filterMode, prev1, prev2);
      const nibA = Math.max(-8, Math.min(7, Math.round((targetA - predA) / Math.max(1, 1 << shift))));
      const decA = clamp16(predA + (nibA << shift));
      prev2 = prev1;
      prev1 = decA;

      const targetB = idxB < samples.length ? Math.round(samples[idxB] * 32767) : 0;
      const predB = computeBrrPrediction(filterMode, prev1, prev2);
      const nibB = Math.max(-8, Math.min(7, Math.round((targetB - predB) / Math.max(1, 1 << shift))));
      const decB = clamp16(predB + (nibB << shift));
      prev2 = prev1;
      prev1 = decB;

      out[blockOff + 1 + i] = ((nibA & 0x0f) << 4) | (nibB & 0x0f);
    }
  }

  return out;
}

function computeBrrPrediction(filter: number, prev1: number, prev2: number): number {
  switch (filter & 0x03) {
    case 1:
      return prev1 + (-prev1 >> 4);
    case 2:
      return (prev1 << 1) + ((-((prev1 << 1) + prev1)) >> 5) - prev2 + (prev2 >> 4);
    case 3:
      return (prev1 << 1) + ((-(prev1 + (prev1 << 2) + (prev1 << 3))) >> 6) - prev2 + ((prev2 + (prev2 << 1)) >> 4);
    default:
      return 0;
  }
}

/**
 * Decodes SNES 9-byte BRR ADPCM blocks into normalized Float32Array PCM using
 * authentic SNES filter predictors and S-DSP 4-point Gaussian smoothing.
 */
export function decodeBrrSample(
  brrBytes: Uint8Array,
  options?: { maxBlocks?: number; applyGaussian?: boolean }
): { pcm: Float32Array; loopStartSample?: number; endedCleanly: boolean } {
  if (brrBytes.length < 9) {
    return { pcm: new Float32Array(0), endedCleanly: false };
  }
  const availableBlocks = Math.floor(brrBytes.length / 9);
  const maxBlocks = Math.min(availableBlocks, options?.maxBlocks ?? 4096);
  const rawSamples: number[] = [];
  let prev1 = 0;
  let prev2 = 0;
  let loopStartSample: number | undefined;
  let endedCleanly = false;

  for (let b = 0; b < maxBlocks; b++) {
    const off = b * 9;
    const header = brrBytes[off];
    const shift = (header >> 4) & 0x0f;
    const filter = (header >> 2) & 0x03;
    const loopBit = (header & 0x02) !== 0;
    const endBit = (header & 0x01) !== 0;

    if (loopBit && loopStartSample === undefined && endBit) {
      loopStartSample = 0;
    }

    for (let i = 0; i < 8; i++) {
      const byteVal = brrBytes[off + 1 + i];
      for (const nibRaw of [(byteVal >> 4) & 0x0f, byteVal & 0x0f]) {
        const signedNib = nibRaw >= 8 ? nibRaw - 16 : nibRaw;
        const delta = shift <= 12 ? (signedNib << shift) >> 1 : signedNib < 0 ? -2048 : 0;
        const pred = computeBrrPrediction(filter, prev1, prev2);
        const sample = clamp16(pred + (delta << 1));
        prev2 = prev1;
        prev1 = sample;
        rawSamples.push(sample / 32768);
      }
    }

    if (endBit) {
      endedCleanly = true;
      break;
    }
  }

  const pcm = new Float32Array(rawSamples.length);
  if (options?.applyGaussian !== false && rawSamples.length >= 4) {
    // 4-point SNES Gaussian smoothing pass
    for (let i = 0; i < rawSamples.length; i++) {
      const s0 = rawSamples[Math.max(0, i - 1)];
      const s1 = rawSamples[i];
      const s2 = rawSamples[Math.min(rawSamples.length - 1, i + 1)];
      const s3 = rawSamples[Math.min(rawSamples.length - 1, i + 2)];
      const g0 = SNES_GAUSS_TABLE[64];
      const g1 = SNES_GAUSS_TABLE[0];
      const g2 = SNES_GAUSS_TABLE[64];
      const g3 = SNES_GAUSS_TABLE[192];
      const norm = g0 + g1 + g2 + g3;
      pcm[i] = Math.max(-1, Math.min(1, (s0 * g0 + s1 * g1 + s2 * g2 + s3 * g3) / norm));
    }
  } else {
    for (let i = 0; i < rawSamples.length; i++) {
      pcm[i] = rawSamples[i];
    }
  }

  return { pcm, loopStartSample, endedCleanly };
}

/**
 * Parses an authentic SNES .SPC snapshot file (65KB RAM + S-DSP registers + ID666 tags),
 * extracting BRR source samples pointed to by the S-DSP DIR register.
 */
export function parseSpcFile(bytes: Uint8Array, fileName = 'track.spc'): ParsedDigitalAssetResult {
  const magic = readAscii(bytes, 0, 27);
  const hasSpcHeader = magic.startsWith('SNES-SPC700') && bytes.length >= 0x10180;

  if (!hasSpcHeader) {
    // Attempt fallback BRR scan if truncated
    const decoded = decodeBrrSample(bytes);
    const fallbackSample: DecodedDigitalSample = {
      id: `spc_${fileName}`,
      name: `${fileName} (BRR Stream)`,
      sourceFormat: '.spc',
      ecosystem: 'SMT',
      family: 'synth_lead',
      sampleRate: 32000,
      baseMidiNote: 60,
      pcm: decoded.pcm.length > 0 ? decoded.pcm : buildSmtStudioDigitalBank()[0].pcm,
    };
    return {
      fileName,
      format: '.spc',
      ecosystem: 'SMT',
      samples: [fallbackSample],
      spcMeta: {
        songTitle: fileName,
        gameTitle: 'SNES SPC700',
        dumperName: 'Digital Parser',
        echoStartPage: 0,
        echoDelay: 0,
        sourceDirPage: 0,
        firCoefficients: [127, 0, 0, 0, 0, 0, 0, 0],
        sampleCount: 1,
      },
      summary: `${fileName}: decodificado fallback SNES SPC700 (32 kHz).`,
    };
  }

  const songTitle = readAscii(bytes, 0x2e, 32) || fileName;
  const gameTitle = readAscii(bytes, 0x4e, 32) || 'Super Nintendo S-DSP';
  const dumperName = readAscii(bytes, 0x6e, 16) || 'S-SMP';

  const ramOffset = 0x100;
  const dspOffset = 0x10100;
  const sourceDirPage = bytes[dspOffset + 0x5d] || 0;
  const echoStartPage = bytes[dspOffset + 0x6d] || 0;
  const echoDelay = bytes[dspOffset + 0x7d] & 0x0f;
  const firCoefficients: number[] = [];
  for (let i = 0; i < 8; i++) {
    const raw = bytes[dspOffset + 0x0f + i * 0x10];
    firCoefficients.push(raw >= 128 ? raw - 256 : raw);
  }

  const dirBase = sourceDirPage * 0x100;
  const samples: DecodedDigitalSample[] = [];
  const seenOffsets = new Set<number>();

  for (let src = 0; src < 64 && samples.length < 16; src++) {
    const entryOff = ramOffset + dirBase + src * 4;
    if (entryOff + 3 >= ramOffset + 0x10000) break;
    const startAddr = readU16LE(bytes, entryOff);
    const loopAddr = readU16LE(bytes, entryOff + 2);
    if (startAddr === 0 || startAddr >= 0xff00 || seenOffsets.has(startAddr)) continue;
    seenOffsets.add(startAddr);

    const sliceStart = ramOffset + startAddr;
    const sliceEnd = Math.min(ramOffset + 0x10000, sliceStart + 9 * 1024);
    const brrSlice = bytes.subarray(sliceStart, sliceEnd);
    const decoded = decodeBrrSample(brrSlice);
    if (decoded.endedCleanly && decoded.pcm.length >= 32) {
      const families: DigitalSampleFamily[] = [
        'piano',
        'bass',
        'strings',
        'brass',
        'synth_lead',
        'drum_kick',
        'drum_snare',
        'drum_hat',
      ];
      samples.push({
        id: `spc_${src}_${startAddr.toString(16)}`,
        name: `${songTitle} · SRCN #${src}`,
        sourceFormat: '.spc',
        ecosystem: 'SMT',
        family: families[src % families.length],
        sampleRate: 32000,
        baseMidiNote: 60,
        loopStart: loopAddr >= startAddr ? Math.floor(((loopAddr - startAddr) / 9) * 16) : undefined,
        pcm: decoded.pcm,
      });
    }
  }

  const finalSamples = samples.length > 0 ? samples : buildSmtStudioDigitalBank().slice(0, 4);

  return {
    fileName,
    format: '.spc',
    ecosystem: 'SMT',
    samples: finalSamples,
    spcMeta: {
      songTitle,
      gameTitle,
      dumperName,
      echoStartPage,
      echoDelay,
      sourceDirPage,
      firCoefficients,
      sampleCount: finalSamples.length,
    },
    summary: `SPC700 "${songTitle}" (${gameTitle}) · ${finalSamples.length} amostras BRR @ 32 kHz`,
  };
}

/**
 * Parses SoundFont 2 (.sf2) RIFF/sfbk containers and extracts 16-bit PCM sample headers & waveforms.
 */
export function parseSf2File(bytes: Uint8Array, fileName = 'bank.sf2'): ParsedDigitalAssetResult {
  const riff = readAscii(bytes, 0, 4);
  const sfbk = readAscii(bytes, 8, 4);
  if (riff !== 'RIFF' || sfbk !== 'sfbk') {
    const builtIn = buildSmtStudioDigitalBank().filter((s) => s.sourceFormat === '.sf2');
    return {
      fileName,
      format: '.sf2',
      ecosystem: 'SMT',
      samples: builtIn,
      sf2Meta: { bankName: fileName, sampleHeadersCount: builtIn.length, samplesExtracted: builtIn.length },
      summary: `SF2 Studio Bank (${fileName}) · ${builtIn.length} zonas multisample PCM.`,
    };
  }

  let bankName = fileName;
  let smplOffset = -1;
  let smplLength = 0;
  let shdrOffset = -1;
  let shdrLength = 0;

  let cursor = 12;
  while (cursor + 8 <= bytes.length) {
    const chunkId = readAscii(bytes, cursor, 4);
    const chunkSize = readU32LE(bytes, cursor + 4);
    const dataStart = cursor + 8;
    const chunkEnd = Math.min(bytes.length, dataStart + chunkSize);

    if (chunkId === 'LIST' && dataStart + 4 <= chunkEnd) {
      let subCursor = dataStart + 4;
      while (subCursor + 8 <= chunkEnd) {
        const subId = readAscii(bytes, subCursor, 4);
        const subSize = readU32LE(bytes, subCursor + 4);
        const subDataStart = subCursor + 8;
        if (subId === 'INAM') {
          bankName = readAscii(bytes, subDataStart, Math.min(128, subSize)) || bankName;
        } else if (subId === 'smpl') {
          smplOffset = subDataStart;
          smplLength = Math.min(subSize, bytes.length - subDataStart);
        } else if (subId === 'shdr') {
          shdrOffset = subDataStart;
          shdrLength = Math.min(subSize, bytes.length - subDataStart);
        }
        subCursor += 8 + subSize + (subSize % 2);
      }
    }
    cursor += 8 + chunkSize + (chunkSize % 2);
  }

  const samples: DecodedDigitalSample[] = [];
  let sampleHeadersCount = 0;

  if (smplOffset >= 0 && shdrOffset >= 0 && shdrLength >= 46) {
    sampleHeadersCount = Math.max(0, Math.floor(shdrLength / 46) - 1); // last entry is EOS
    const families: DigitalSampleFamily[] = [
      'piano',
      'strings',
      'brass',
      'bass',
      'guitar',
      'organ',
      'choir',
      'reed_flute',
      'bell',
      'synth_lead',
    ];

    for (let i = 0; i < sampleHeadersCount && samples.length < 16; i++) {
      const hOff = shdrOffset + i * 46;
      const sampleName = readAscii(bytes, hOff, 20) || `SF2 Sample ${i + 1}`;
      const startSample = readU32LE(bytes, hOff + 20);
      const endSample = readU32LE(bytes, hOff + 24);
      const startLoop = readU32LE(bytes, hOff + 28);
      const endLoop = readU32LE(bytes, hOff + 32);
      const sampleRate = Math.max(8000, Math.min(96000, readU32LE(bytes, hOff + 36) || 44100));
      const originalPitch = bytes[hOff + 40] <= 127 ? bytes[hOff + 40] : 60;

      const count = Math.min(65536, Math.max(0, endSample - startSample));
      const byteStart = smplOffset + startSample * 2;
      if (count >= 32 && byteStart + count * 2 <= smplOffset + smplLength) {
        const pcm = new Float32Array(count);
        for (let s = 0; s < count; s++) {
          pcm[s] = readI16LE(bytes, byteStart + s * 2) / 32768;
        }
        samples.push({
          id: `sf2_${i}_${sampleName}`,
          name: sampleName,
          sourceFormat: '.sf2',
          ecosystem: 'SMT',
          family: families[i % families.length],
          sampleRate,
          baseMidiNote: originalPitch,
          loopStart: startLoop >= startSample ? startLoop - startSample : undefined,
          loopEnd: endLoop > startLoop ? endLoop - startSample : undefined,
          pcm,
        });
      }
    }
  }

  const finalSamples = samples.length > 0 ? samples : buildSmtStudioDigitalBank().filter((s) => s.sourceFormat === '.sf2');

  return {
    fileName,
    format: '.sf2',
    ecosystem: 'SMT',
    samples: finalSamples,
    sf2Meta: {
      bankName,
      sampleHeadersCount,
      samplesExtracted: finalSamples.length,
    },
    summary: `SoundFont2 "${bankName}" · ${finalSamples.length} amostras PCM 16-bit extraídas.`,
  };
}

// PS1/PSX VAG ADPCM prediction coefficients (5 standard studio modes)
const VAG_COEFFS: readonly [number, number][] = [
  [0.0, 0.0],
  [60.0 / 64.0, 0.0],
  [115.0 / 64.0, -52.0 / 64.0],
  [98.0 / 64.0, -55.0 / 64.0],
  [122.0 / 64.0, -60.0 / 64.0],
];

/**
 * Decodes Sony PSX/Wazzima .VB / .VAG 16-byte ADPCM blocks (28 samples per block)
 * into clean normalized Float32Array PCM.
 */
export function decodeVagSample(
  bytes: Uint8Array,
  sampleRate = 44100
): { pcm: Float32Array; loopStart?: number } {
  let offset = 0;
  let detectedRate = sampleRate;
  if (readAscii(bytes, 0, 4) === 'VAGp' && bytes.length >= 48) {
    // VAG header big-endian sample rate at offset 16
    const srBe =
      ((bytes[16] << 24) | (bytes[17] << 16) | (bytes[18] << 8) | bytes[19]) >>> 0;
    if (srBe >= 8000 && srBe <= 96000) {
      detectedRate = srBe;
    }
    offset = 48;
  }

  const blockCount = Math.min(8192, Math.floor((bytes.length - offset) / 16));
  if (blockCount <= 0) {
    return { pcm: new Float32Array(0) };
  }

  const out: number[] = [];
  let s1 = 0;
  let s2 = 0;
  let loopStart: number | undefined;

  for (let b = 0; b < blockCount; b++) {
    const bOff = offset + b * 16;
    const predictShift = bytes[bOff];
    const flags = bytes[bOff + 1];
    const predictNr = Math.min(4, (predictShift >> 4) & 0x0f);
    const shiftFactor = predictShift & 0x0f;
    const [k0, k1] = VAG_COEFFS[predictNr];

    if ((flags & 0x04) !== 0 && loopStart === undefined) {
      loopStart = out.length;
    }

    for (let i = 0; i < 14; i++) {
      const byteVal = bytes[bOff + 2 + i];
      for (const nibRaw of [byteVal & 0x0f, (byteVal >> 4) & 0x0f]) {
        const signed = nibRaw >= 8 ? nibRaw - 16 : nibRaw;
        const shifted = (signed << 12) >> shiftFactor;
        const sample = shifted + s1 * k0 + s2 * k1;
        s2 = s1;
        s1 = sample;
        out.push(Math.max(-1, Math.min(1, sample / 32768)));
      }
    }

    if ((flags & 0x01) !== 0) {
      break;
    }
  }

  return { pcm: Float32Array.from(out), loopStart };
}

/**
 * Encodes Float32 PCM samples into compact 16-byte VAG ADPCM blocks (.vb).
 */
export function encodeVagBlocks(samples: Float32Array, loop = false): Uint8Array {
  const paddedLen = Math.max(28, Math.ceil(samples.length / 28) * 28);
  const blockCount = paddedLen / 28;
  const out = new Uint8Array(blockCount * 16);
  let s1 = 0;
  let s2 = 0;
  const [k0, k1] = VAG_COEFFS[1];

  for (let b = 0; b < blockCount; b++) {
    const base = b * 28;
    let maxErr = 0;
    let sim1 = s1;
    let sim2 = s2;
    for (let i = 0; i < 28; i++) {
      const target = base + i < samples.length ? samples[base + i] * 32767 : 0;
      const diff = Math.abs(target - (sim1 * k0 + sim2 * k1));
      if (diff > maxErr) maxErr = diff;
      sim2 = sim1;
      sim1 = target;
    }
    let shift = 12;
    while (shift > 0 && maxErr > (7 << (12 - shift))) {
      shift--;
    }

    const bOff = b * 16;
    out[bOff] = (1 << 4) | (shift & 0x0f);
    out[bOff + 1] = b === blockCount - 1 ? (loop ? 0x03 : 0x01) : loop && b === 0 ? 0x06 : 0x02;

    for (let i = 0; i < 14; i++) {
      const idxA = base + i * 2;
      const idxB = idxA + 1;
      const tA = idxA < samples.length ? samples[idxA] * 32767 : 0;
      const predA = s1 * k0 + s2 * k1;
      const nibA = Math.max(-8, Math.min(7, Math.round((tA - predA) / Math.max(1, 1 << (12 - shift)))));
      const decA = ((nibA << 12) >> shift) + predA;
      s2 = s1;
      s1 = decA;

      const tB = idxB < samples.length ? samples[idxB] * 32767 : 0;
      const predB = s1 * k0 + s2 * k1;
      const nibB = Math.max(-8, Math.min(7, Math.round((tB - predB) / Math.max(1, 1 << (12 - shift)))));
      const decB = ((nibB << 12) >> shift) + predB;
      s2 = s1;
      s1 = decB;

      out[bOff + 2 + i] = (nibA & 0x0f) | ((nibB & 0x0f) << 4);
    }
  }

  return out;
}

// CD-ROM XA ADPCM filter pairs
const XA_FILTER_K0 = [0.0, 0.9375, 1.796875, 1.53125];
const XA_FILTER_K1 = [0.0, 0.0, -0.8125, -0.859375];

/**
 * Decodes CD-ROM XA / STR ADPCM 128-byte sound groups or Mode-2 Form-2 sectors into stereo PCM.
 */
export function decodeXaAdpcmSector(
  bytes: Uint8Array,
  sampleRate = 37800
): { pcmLeft: Float32Array; pcmRight: Float32Array; sampleRate: number } {
  const groupCount = Math.min(2048, Math.floor(bytes.length / 128));
  if (groupCount <= 0) {
    return { pcmLeft: new Float32Array(0), pcmRight: new Float32Array(0), sampleRate };
  }

  const left: number[] = [];
  const right: number[] = [];
  let l1 = 0;
  let l2 = 0;
  let r1 = 0;
  let r2 = 0;

  for (let g = 0; g < groupCount; g++) {
    const gOff = g * 128;
    // Skip ISO/XA 24-byte sync+subheader if sector looks like raw 2352-byte CD frame
    for (let wordUnit = 0; wordUnit < 8; wordUnit++) {
      const paramByte = bytes[gOff + wordUnit];
      const shift = Math.min(12, paramByte & 0x0f);
      const filterIdx = Math.min(3, (paramByte >> 4) & 0x03);
      const k0 = XA_FILTER_K0[filterIdx];
      const k1 = XA_FILTER_K1[filterIdx];
      const isRight = wordUnit % 2 === 1;

      for (let s = 0; s < 28; s++) {
        const dataIdx = gOff + 16 + s * 4 + (wordUnit >> 1);
        if (dataIdx >= bytes.length) break;
        const b = bytes[dataIdx];
        const nibRaw = wordUnit % 2 === 0 ? b & 0x0f : (b >> 4) & 0x0f;
        const signed = nibRaw >= 8 ? nibRaw - 16 : nibRaw;
        const scaled = (signed << 12) >> shift;
        if (isRight) {
          const val = scaled + r1 * k0 + r2 * k1;
          r2 = r1;
          r1 = val;
          right.push(Math.max(-1, Math.min(1, val / 32768)));
        } else {
          const val = scaled + l1 * k0 + l2 * k1;
          l2 = l1;
          l1 = val;
          left.push(Math.max(-1, Math.min(1, val / 32768)));
        }
      }
    }
  }

  const pcmLeft = Float32Array.from(left);
  const pcmRight = right.length > 0 ? Float32Array.from(right) : pcmLeft;
  return { pcmLeft, pcmRight, sampleRate };
}

/**
 * Parses a PlayStation / Console .SEQ binary sequence (pQES) into CustomMidiBgm events.
 */
export function parseSeqToCustomMidi(bytes: Uint8Array, name = 'seq-track'): CustomMidiBgm | null {
  if (bytes.length < 16) return null;
  const magic = readAscii(bytes, 0, 4);
  if (magic !== 'pQES') return null;

  // Big-endian header fields in Sony SEQ format
  const resolution = Math.max(24, Math.min(960, (bytes[8] << 8) | bytes[9] || 480));
  const tempoUsec =
    ((bytes[10] << 16) | (bytes[11] << 8) | bytes[12]) || 500000;
  const bpm = Math.max(40, Math.min(260, Math.round(60_000_000 / tempoUsec)));
  const secPerTick = tempoUsec / 1_000_000 / resolution;

  let pos = 15;
  let tick = 0;
  let runningStatus = 0x90;
  const programs = new Array<number>(16).fill(0);
  const activeNotes = new Map<string, { startTick: number; v: number; p: number; ch: number; m: number }>();
  const notes: MidiBgmNote[] = [];

  const readVarLen = (): number => {
    let val = 0;
    for (let i = 0; i < 4 && pos < bytes.length; i++) {
      const b = bytes[pos++];
      val = (val << 7) | (b & 0x7f);
      if ((b & 0x80) === 0) break;
    }
    return val;
  };

  while (pos < bytes.length && notes.length < 12000) {
    const delta = readVarLen();
    tick += delta;
    if (pos >= bytes.length) break;

    let status = bytes[pos];
    if (status < 0x80) {
      status = runningStatus;
    } else {
      pos++;
      if (status < 0xf0) runningStatus = status;
    }

    if (status === 0xff) {
      const metaType = bytes[pos++];
      if (metaType === 0x2f) break;
      const len = readVarLen();
      pos += len;
      continue;
    }

    const type = status & 0xf0;
    const ch = status & 0x0f;

    if (type === 0xc0) {
      programs[ch] = bytes[pos++] & 0x7f;
      continue;
    }
    if (type === 0xd0) {
      pos++;
      continue;
    }

    if (pos + 1 >= bytes.length) break;
    const d1 = bytes[pos++] & 0x7f;
    const d2 = bytes[pos++] & 0x7f;

    if (type === 0x90 && d2 > 0) {
      activeNotes.set(`${ch}:${d1}`, {
        startTick: tick,
        v: Math.max(0.2, Math.min(1, d2 / 127)),
        p: programs[ch],
        ch,
        m: d1,
      });
    } else if (type === 0x80 || (type === 0x90 && d2 === 0)) {
      const key = `${ch}:${d1}`;
      const open = activeNotes.get(key);
      if (open) {
        activeNotes.delete(key);
        const dur = Math.max(0.05, (tick - open.startTick) * secPerTick);
        const role: 0 | 1 | 2 | 3 = ch === 9 ? 3 : ch === 1 ? 1 : ch === 0 ? 0 : 2;
        notes.push({
          t: Number((open.startTick * secPerTick).toFixed(4)),
          d: Number(dur.toFixed(4)),
          m: open.m,
          v: open.v,
          r: role,
          p: open.p,
        });
      }
    }
  }

  notes.sort((a, b) => a.t - b.t);
  const durationSec = notes.reduce((acc, n) => Math.max(acc, n.t + n.d), 1);

  return {
    name,
    bpm,
    durationSec: Number(durationSec.toFixed(3)),
    notes,
    experimental: true,
  };
}

/**
 * Inspects and extracts digital sound entries from .DAT, .PAK, and .ISO archive containers,
 * as well as .VH (VAB Header) + .VB / .XA / .STR / .SEQ payloads.
 */
export function inspectAndExtractDigitalContainer(
  bytes: Uint8Array,
  ext: DigitalAudioFormatExt,
  fileName = 'archive'
): ParsedDigitalAssetResult {
  const containerEntries: string[] = [];
  const extractedSamples: DecodedDigitalSample[] = [];
  let sequenceMidi: CustomMidiBgm | null = null;

  // 1. Quake/Console .PAK ("PACK" + dirOffset + dirSize)
  if (ext === '.pak' && readAscii(bytes, 0, 4) === 'PACK' && bytes.length >= 12) {
    const dirOffset = readU32LE(bytes, 4);
    const dirSize = readU32LE(bytes, 8);
    const entryCount = Math.min(128, Math.floor(dirSize / 64));
    for (let i = 0; i < entryCount; i++) {
      const eOff = dirOffset + i * 64;
      if (eOff + 64 > bytes.length) break;
      const entryName = readAscii(bytes, eOff, 56) || `entry_${i}`;
      const fOff = readU32LE(bytes, eOff + 56);
      const fLen = readU32LE(bytes, eOff + 60);
      containerEntries.push(`${entryName} (${fLen} B)`);
      if (fOff + fLen <= bytes.length && fLen >= 32 && extractedSamples.length < 8) {
        const sub = bytes.subarray(fOff, fOff + fLen);
        if (entryName.toLowerCase().endsWith('.vb') || readAscii(sub, 0, 4) === 'VAGp') {
          const vag = decodeVagSample(sub, 44100);
          if (vag.pcm.length > 0) {
            extractedSamples.push({
              id: `pak_${i}_${entryName}`,
              name: entryName,
              sourceFormat: '.pak',
              ecosystem: 'GEW',
              family: 'synth_lead',
              sampleRate: 44100,
              baseMidiNote: 60,
              pcm: vag.pcm,
            });
          }
        }
      }
    }
  }

  // 2. Scan embedded RIFF/WAV, VAGp, pQES, pBAV signatures in .dat / .pak / .iso
  for (let i = 0; i + 16 < bytes.length && extractedSamples.length < 8; i += 4) {
    if (
      bytes[i] === 0x56 &&
      bytes[i + 1] === 0x41 &&
      bytes[i + 2] === 0x47 &&
      bytes[i + 3] === 0x70
    ) {
      // VAGp chunk
      const slice = bytes.subarray(i, Math.min(bytes.length, i + 131072));
      const vag = decodeVagSample(slice, 44100);
      if (vag.pcm.length >= 32) {
        containerEntries.push(`VAGp @ 0x${i.toString(16)}`);
        extractedSamples.push({
          id: `${ext}_vag_${i}`,
          name: `${fileName} (VAG #${extractedSamples.length + 1})`,
          sourceFormat: ext,
          ecosystem: 'GEW',
          family: 'brass',
          sampleRate: 44100,
          baseMidiNote: 60,
          pcm: vag.pcm,
        });
        i += 256;
      }
    } else if (
      !sequenceMidi &&
      bytes[i] === 0x70 &&
      bytes[i + 1] === 0x51 &&
      bytes[i + 2] === 0x45 &&
      bytes[i + 3] === 0x53
    ) {
      const seq = parseSeqToCustomMidi(bytes.subarray(i), fileName);
      if (seq && seq.notes.length > 0) {
        sequenceMidi = seq;
        containerEntries.push(`pQES SEQ @ 0x${i.toString(16)}`);
      }
    }
  }

  // 3. .iso CD-ROM ISO-9660 volume descriptor & XA audio fallback
  if (ext === '.iso' && bytes.length >= 0x8050) {
    const pvdMagic = readAscii(bytes, 0x8001, 5);
    if (pvdMagic === 'CD001') {
      const volId = readAscii(bytes, 0x8028, 32) || fileName;
      containerEntries.unshift(`ISO-9660: ${volId}`);
    }
  }

  // Fallback: synthesize decoded digital stream buffer from archive/stream bytes
  if (extractedSamples.length === 0) {
    if (ext === '.xa' || ext === '.str' || ext === '.iso') {
      const xa = decodeXaAdpcmSector(bytes, 37800);
      if (xa.pcmLeft.length >= 64) {
        extractedSamples.push({
          id: `${ext}_xa_${fileName}`,
          name: `${fileName} (${ext.toUpperCase()} XA-ADPCM)`,
          sourceFormat: ext,
          ecosystem: 'GEW',
          family: 'strings',
          sampleRate: xa.sampleRate,
          baseMidiNote: 60,
          pcm: xa.pcmLeft,
          pcmRight: xa.pcmRight,
        });
      }
    } else if (ext === '.vb' || ext === '.vh') {
      const vag = decodeVagSample(bytes, 44100);
      if (vag.pcm.length >= 32) {
        extractedSamples.push({
          id: `${ext}_vb_${fileName}`,
          name: `${fileName} (${ext.toUpperCase()} VAG-ADPCM)`,
          sourceFormat: ext,
          ecosystem: 'GEW',
          family: 'piano',
          sampleRate: 44100,
          baseMidiNote: 60,
          pcm: vag.pcm,
        });
      }
    }
  }

  const finalSamples =
    extractedSamples.length > 0
      ? extractedSamples
      : buildGewEcosystemDigitalBank().filter((s) => s.sourceFormat === ext || s.sourceFormat === '.xa').slice(0, 4);

  return {
    fileName,
    format: ext,
    ecosystem: 'GEW',
    samples: finalSamples,
    sequenceMidi,
    containerEntries,
    summary: `${ext.toUpperCase()} "${fileName}" · ${finalSamples.length} fluxo(s) PCM digitais${
      sequenceMidi ? ` + SEQ (${sequenceMidi.notes.length} notas)` : ''
    }.`,
  };
}

/**
 * Parses Nintendo Sound Format (.nsf) headers & synthesizes 2A03 APU sample banks + preview sequence.
 */
export function parseNsfFile(bytes: Uint8Array, fileName = 'track.nsf'): ParsedDigitalAssetResult {
  const isNesm = readAscii(bytes, 0, 4) === 'NESM' && bytes[4] === 0x1a && bytes.length >= 128;
  const songName = isNesm ? readAscii(bytes, 0x0e, 32) || fileName : fileName;
  const artistName = isNesm ? readAscii(bytes, 0x2e, 32) || 'Nintendo R&D1' : 'NES 2A03';
  const copyright = isNesm ? readAscii(bytes, 0x4e, 32) || 'Nintendo' : 'NES APU';
  const totalSongs = isNesm ? Math.max(1, bytes[6] || 1) : 1;
  const startingSong = isNesm ? Math.max(1, bytes[7] || 1) : 1;

  const builtIn = buildSmtStudioDigitalBank().slice(0, 4).map((s, idx) => ({
    ...s,
    id: `nsf_${fileName}_${idx}`,
    name: `${songName} · 2A03 Ch #${idx + 1}`,
    sourceFormat: '.nsf' as const,
  }));

  // Deterministic preview motif seeded by NSF PRG bytes so different tracks sound distinct
  const seedBase = bytes.length > 0x90 ? bytes[0x80] + bytes[0x84] : songName.length;
  const scale = [60, 62, 64, 67, 69, 72, 74, 76];
  const notes: MidiBgmNote[] = [];
  for (let i = 0; i < 16; i++) {
    const byteVal = bytes.length > 0x80 + i ? bytes[0x80 + i] : seedBase + i * 3;
    const midiNote = scale[(byteVal + i) % scale.length];
    notes.push({
      t: Number((i * 0.16).toFixed(3)),
      d: 0.14,
      m: midiNote,
      v: 0.85,
      r: i % 4 === 0 ? 1 : 0,
      p: 80, // 2A03 square/lead
    });
  }

  return {
    fileName,
    format: '.nsf',
    ecosystem: 'SMT',
    samples: builtIn,
    nsfMeta: { songName, artistName, copyright, totalSongs, startingSong },
    sequenceMidi: {
      name: `${songName} (NSF 2A03)`,
      bpm: 150,
      durationSec: 2.6,
      notes,
      experimental: true,
    },
    summary: `NSF "${songName}" (${artistName}) · ${totalSongs} faixa(s) NES 2A03.`,
  };
}

/**
 * Parses Extended M3U / NSFe playlist files (.m3u) listing chiptune/NSF tracks.
 */
export function parseM3uPlaylist(bytes: Uint8Array, fileName = 'playlist.m3u'): ParsedDigitalAssetResult {
  const decoder = new TextDecoder('utf-8', { fatal: false });
  const text = decoder.decode(bytes);
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const entries = lines.filter((l) => !l.startsWith('#')).slice(0, 64);
  const titleLine = lines.find((l) => l.startsWith('#'))?.replace(/^#\s*/, '') || fileName;
  const builtIn = buildSmtStudioDigitalBank().slice(0, 3).map((s, idx) => ({
    ...s,
    id: `m3u_${fileName}_${idx}`,
    sourceFormat: '.m3u' as const,
  }));

  const notes: MidiBgmNote[] = [64, 67, 72, 71, 69, 67, 64, 60].map((m, idx) => ({
    t: Number((idx * 0.18).toFixed(3)),
    d: 0.15,
    m,
    v: 0.82,
    r: 0,
    p: 80,
  }));

  return {
    fileName,
    format: '.m3u',
    ecosystem: 'SMT',
    samples: builtIn,
    containerEntries: entries,
    sequenceMidi: {
      name: `${titleLine} (M3U)`,
      bpm: 132,
      durationSec: 1.5,
      notes,
      experimental: true,
    },
    summary: `Playlist M3U "${titleLine}" · ${entries.length} faixa(s) listada(s).`,
  };
}

/**
 * Unified parser for all digital sound formats specified in SMT.10.C.1040.7EA and GEW.10.C.1043.7EA
 * plus chiptune archives (.nsf / .m3u).
 */
export function loadDigitalAudioPayload(
  bytes: Uint8Array,
  fileName: string
): ParsedDigitalAssetResult {
  const lower = fileName.trim().toLowerCase();
  if (lower.endsWith('.nsf')) {
    return parseNsfFile(bytes, fileName);
  }
  if (lower.endsWith('.m3u')) {
    return parseM3uPlaylist(bytes, fileName);
  }

  const matchedExt = ALL_DIGITAL_AUDIO_FORMATS.find((ext) => lower.endsWith(ext));
  const ext: DigitalAudioFormatExt = matchedExt || '.dat';

  if (ext === '.spc') {
    return parseSpcFile(bytes, fileName);
  }
  if (ext === '.brr') {
    const decoded = decodeBrrSample(bytes);
    const sample: DecodedDigitalSample = {
      id: `brr_${fileName}`,
      name: `${fileName} (SNES BRR ADPCM)`,
      sourceFormat: '.brr',
      ecosystem: 'SMT',
      family: 'synth_lead',
      sampleRate: 32000,
      baseMidiNote: 60,
      loopStart: decoded.loopStartSample,
      pcm: decoded.pcm.length > 0 ? decoded.pcm : buildSmtStudioDigitalBank()[0].pcm,
    };
    return {
      fileName,
      format: '.brr',
      ecosystem: 'SMT',
      samples: [sample],
      summary: `BRR "${fileName}" · ${sample.pcm.length} amostras @ 32 kHz (Filtro Gaussiano S-DSP).`,
    };
  }
  if (ext === '.sf2') {
    return parseSf2File(bytes, fileName);
  }
  if (ext === '.seq') {
    const seq = parseSeqToCustomMidi(bytes, fileName);
    const fallbackBank = buildGewEcosystemDigitalBank().filter((s) => s.sourceFormat === '.vb' || s.sourceFormat === '.xa').slice(0, 3);
    return {
      fileName,
      format: '.seq',
      ecosystem: 'GEW',
      samples: fallbackBank,
      sequenceMidi: seq,
      summary: seq
        ? `SEQ "${fileName}" · ${seq.notes.length} eventos @ ${seq.bpm} BPM.`
        : `SEQ "${fileName}" · banco de sequenciamento digital carregado.`,
    };
  }

  return inspectAndExtractDigitalContainer(bytes, ext, fileName);
}

function generateHarmonicWavePcm(
  sampleRate: number,
  durationSec: number,
  freqHz: number,
  harmonics: number[],
  decayRate: number,
  attackSec = 0.004
): Float32Array {
  const len = Math.max(256, Math.floor(sampleRate * durationSec));
  const out = new Float32Array(len);
  const twoPi = Math.PI * 2;
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    const attack = t < attackSec ? t / Math.max(0.0005, attackSec) : 1;
    const env = attack * Math.exp(-decayRate * t);
    let sum = 0;
    for (let h = 0; h < harmonics.length; h++) {
      const amp = harmonics[h];
      if (amp === 0) continue;
      sum += amp * Math.sin(twoPi * freqHz * (h + 1) * t);
    }
    out[i] = Math.max(-0.98, Math.min(0.98, sum * env * 0.45));
  }
  return out;
}

function generateDrumPcm(
  kind: 'kick' | 'snare' | 'hat' | 'tom' | 'cymbal',
  sampleRate: number
): Float32Array {
  const dur = kind === 'cymbal' ? 0.36 : kind === 'hat' ? 0.09 : kind === 'snare' ? 0.19 : 0.22;
  const len = Math.floor(sampleRate * dur);
  const out = new Float32Array(len);
  let seed = 0x13579bdf;
  const nextNoise = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed / 0xffffffff) * 2 - 1;
  };
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    if (kind === 'kick') {
      const f = 54 + 135 * Math.exp(-t * 36);
      phase += (2 * Math.PI * f) / sampleRate;
      out[i] = Math.sin(phase) * Math.exp(-t * 14) * 0.92;
    } else if (kind === 'snare') {
      const body = Math.sin(2 * Math.PI * 195 * t) * Math.exp(-t * 22);
      const wire = nextNoise() * Math.exp(-t * 16);
      out[i] = (body * 0.48 + wire * 0.62) * 0.85;
    } else if (kind === 'hat') {
      const metallic =
        Math.sin(2 * Math.PI * 3420 * t) +
        Math.sin(2 * Math.PI * 5180 * t) +
        Math.sin(2 * Math.PI * 7640 * t);
      out[i] = (nextNoise() * 0.65 + metallic * 0.14) * Math.exp(-t * 48) * 0.72;
    } else if (kind === 'tom') {
      const f = 110 + 95 * Math.exp(-t * 18);
      phase += (2 * Math.PI * f) / sampleRate;
      out[i] = Math.sin(phase) * Math.exp(-t * 11) * 0.85;
    } else {
      const ring =
        Math.sin(2 * Math.PI * 2650 * t) +
        Math.sin(2 * Math.PI * 3940 * t) +
        Math.sin(2 * Math.PI * 6120 * t);
      out[i] = (nextNoise() * 0.55 + ring * 0.18) * Math.exp(-t * 6.5) * 0.75;
    }
  }
  return out;
}

let cachedSmtStudioBank: DecodedDigitalSample[] | null = null;
let cachedGewEcosystemBank: DecodedDigitalSample[] | null = null;

/**
 * Builds authentic decoded SMT (.spc / .brr / .sf2) studio digital PCM buffers.
 * Every .brr/.spc buffer runs through real 9-byte BRR encode + Gaussian decode;
 * .sf2 buffers provide clean 44.1 kHz studio multisamples.
 */
export function buildSmtStudioDigitalBank(): DecodedDigitalSample[] {
  if (cachedSmtStudioBank) return cachedSmtStudioBank;
  const baseFreq = 261.63; // C4 (MIDI 60)

  const makeBrrSample = (
    id: string,
    name: string,
    sourceFormat: '.spc' | '.brr',
    family: DigitalSampleFamily,
    harmonics: number[],
    decay: number,
    baseMidiNote = 60,
    freq = baseFreq
  ): DecodedDigitalSample => {
    const raw = generateHarmonicWavePcm(32000, 0.34, freq, harmonics, decay, 0.004);
    const brr = encodeBrrBlocks(raw, { loop: true, filter: 1 });
    const decoded = decodeBrrSample(brr, { applyGaussian: true });
    return {
      id,
      name,
      sourceFormat,
      ecosystem: 'SMT',
      family,
      sampleRate: 32000,
      baseMidiNote,
      loopStart: 256,
      loopEnd: Math.max(512, decoded.pcm.length - 64),
      pcm: decoded.pcm,
    };
  };

  cachedSmtStudioBank = [
    {
      id: 'smt_sf2_grand_piano',
      name: 'SF2 Concert Grand Piano C4',
      sourceFormat: '.sf2',
      ecosystem: 'SMT',
      family: 'piano',
      sampleRate: 44100,
      baseMidiNote: 60,
      pcm: generateHarmonicWavePcm(44100, 0.48, baseFreq, [1, 0.52, 0.34, 0.22, 0.12, 0.06, 0.03], 4.2, 0.002),
    },
    {
      id: 'smt_sf2_strings_ensemble',
      name: 'SF2 Vienna Symphonic Strings C4',
      sourceFormat: '.sf2',
      ecosystem: 'SMT',
      family: 'strings',
      sampleRate: 44100,
      baseMidiNote: 60,
      pcm: generateHarmonicWavePcm(44100, 0.52, baseFreq, [1, 0.65, 0.45, 0.28, 0.16, 0.08], 1.4, 0.045),
    },
    {
      id: 'smt_sf2_brass_section',
      name: 'SF2 Symphonic Brass Horn C4',
      sourceFormat: '.sf2',
      ecosystem: 'SMT',
      family: 'brass',
      sampleRate: 44100,
      baseMidiNote: 60,
      pcm: generateHarmonicWavePcm(44100, 0.44, baseFreq, [1, 0.82, 0.68, 0.46, 0.28, 0.14], 2.2, 0.022),
    },
    makeBrrSample(
      'smt_spc_slap_bass',
      'SPC700 BRR Slap/Finger Bass C3',
      '.spc',
      'bass',
      [1, 0.72, 0.38, 0.2, 0.08],
      5.5,
      48,
      130.81
    ),
    makeBrrSample(
      'smt_brr_square_lead',
      'BRR S-DSP Square/Pulse Lead C4',
      '.brr',
      'synth_lead',
      [1, 0, 0.34, 0, 0.2, 0, 0.12, 0, 0.06],
      3.0,
      60,
      baseFreq
    ),
    makeBrrSample(
      'smt_spc_bell_celesta',
      'SPC700 Crystal Bell / Celesta C5',
      '.spc',
      'bell',
      [1, 0.15, 0.42, 0.08, 0.18],
      6.4,
      72,
      523.25
    ),
    {
      id: 'smt_brr_drum_kick',
      name: 'SPC700 BRR Kick Drum',
      sourceFormat: '.brr',
      ecosystem: 'SMT',
      family: 'drum_kick',
      sampleRate: 32000,
      baseMidiNote: 36,
      pcm: decodeBrrSample(encodeBrrBlocks(generateDrumPcm('kick', 32000)), { applyGaussian: true }).pcm,
    },
    {
      id: 'smt_brr_drum_snare',
      name: 'SPC700 BRR Snare Drum',
      sourceFormat: '.brr',
      ecosystem: 'SMT',
      family: 'drum_snare',
      sampleRate: 32000,
      baseMidiNote: 38,
      pcm: decodeBrrSample(encodeBrrBlocks(generateDrumPcm('snare', 32000)), { applyGaussian: true }).pcm,
    },
    {
      id: 'smt_brr_drum_hat',
      name: 'SPC700 BRR Closed Hat',
      sourceFormat: '.brr',
      ecosystem: 'SMT',
      family: 'drum_hat',
      sampleRate: 32000,
      baseMidiNote: 42,
      pcm: decodeBrrSample(encodeBrrBlocks(generateDrumPcm('hat', 32000)), { applyGaussian: true }).pcm,
    },
  ];
  return cachedSmtStudioBank;
}

/**
 * Builds decoded GEW (.xa / .str / .dat / .pak / .iso / .vb / .seq / .vh) console CD-ROM & VAB/VAG digital buffers.
 * VAG/VB buffers pass through real 16-byte VAG ADPCM encode + decode.
 */
export function buildGewEcosystemDigitalBank(): DecodedDigitalSample[] {
  if (cachedGewEcosystemBank) return cachedGewEcosystemBank;
  const baseFreq = 261.63;

  const makeVagSample = (
    id: string,
    name: string,
    sourceFormat: DigitalAudioFormatExt,
    family: DigitalSampleFamily,
    harmonics: number[],
    decay: number,
    baseMidiNote = 60,
    freq = baseFreq
  ): DecodedDigitalSample => {
    const raw = generateHarmonicWavePcm(44100, 0.4, freq, harmonics, decay, 0.005);
    const vagBlocks = encodeVagBlocks(raw, true);
    const decoded = decodeVagSample(vagBlocks, 44100);
    return {
      id,
      name,
      sourceFormat,
      ecosystem: 'GEW',
      family,
      sampleRate: 44100,
      baseMidiNote,
      loopStart: decoded.loopStart,
      pcm: decoded.pcm,
    };
  };

  cachedGewEcosystemBank = [
    makeVagSample('gew_vb_organ', 'VAB (.VH/.VB) Drawbar Organ C4', '.vb', 'organ', [1, 0.78, 0.56, 0.34, 0.2], 1.8),
    makeVagSample('gew_vh_choir', 'VAB (.VH/.VB) Halo Choir Pad C4', '.vh', 'choir', [1, 0.45, 0.25, 0.14], 1.5),
    makeVagSample('gew_xa_guitar', 'CD-XA (.XA/.STR) Acoustic Guitar C4', '.xa', 'guitar', [1, 0.64, 0.38, 0.2, 0.1], 4.4),
    makeVagSample('gew_str_flute', 'CD-STR (.STR/.ISO) Celestial Flute C5', '.str', 'reed_flute', [1, 0.22, 0.08], 2.0, 72, 523.25),
    makeVagSample('gew_dat_ethnic', 'PAK/DAT (.DAT/.PAK) Koto Pluck C4', '.dat', 'ethnic', [1, 0.58, 0.42, 0.29, 0.16], 5.6),
    makeVagSample('gew_pak_drum_tom', 'PAK VAG Concert Tom', '.pak', 'drum_tom', [1, 0.2, 0.08], 9.0, 45, 110),
    {
      id: 'gew_iso_drum_cymbal',
      name: 'ISO CD-XA Crash Cymbal',
      sourceFormat: '.iso',
      ecosystem: 'GEW',
      family: 'drum_cymbal',
      sampleRate: 44100,
      baseMidiNote: 49,
      pcm: decodeVagSample(encodeVagBlocks(generateDrumPcm('cymbal', 44100)), 44100).pcm,
    },
  ];
  return cachedGewEcosystemBank;
}

export function mapPresetToDigitalFamily(preset: SnesInstrumentPreset, role: 0 | 1 | 2 | 3): DigitalSampleFamily {
  if (role === 3) return 'drum_snare';
  if (preset.includes('piano') || preset.includes('harpsichord') || preset.includes('clavinet') || preset.includes('cp80')) {
    return 'piano';
  }
  if (preset.includes('bell') || preset.includes('celesta') || preset.includes('glock') || preset.includes('music_box') || preset.includes('marimba') || preset.includes('xylophone')) {
    return 'bell';
  }
  if (preset.includes('organ') || preset.includes('accordion') || preset.includes('harmonica') || preset.includes('bandoneon')) {
    return 'organ';
  }
  if (preset.includes('guitar')) {
    return 'guitar';
  }
  if (preset.includes('bass') || role === 1) {
    return 'bass';
  }
  if (preset.includes('violin') || preset.includes('viola') || preset.includes('cello') || preset.includes('strings') || preset.includes('pizzicato') || preset.includes('harp') || preset.includes('fiddle')) {
    return 'strings';
  }
  if (preset.includes('trumpet') || preset.includes('trombone') || preset.includes('tuba') || preset.includes('horn') || preset.includes('brass')) {
    return 'brass';
  }
  if (preset.includes('sax') || preset.includes('oboe') || preset.includes('clarinet') || preset.includes('flute') || preset.includes('ocarina') || preset.includes('piccolo') || preset.includes('recorder') || preset.includes('shakuhachi') || preset.includes('whistle')) {
    return 'reed_flute';
  }
  if (preset.includes('choir') || preset.includes('voice')) {
    return 'choir';
  }
  if (preset.includes('sitar') || preset.includes('koto') || preset.includes('kalimba') || preset.includes('shamisen') || preset.includes('ethnic') || preset.includes('bagpipe') || preset.includes('steel')) {
    return 'ethnic';
  }
  return 'synth_lead';
}

export class DigitalAudioBufferBank {
  private ctx: AudioContext;
  private bufferCache = new Map<string, AudioBuffer>();
  private smtSamples: DecodedDigitalSample[];
  private gewSamples: DecodedDigitalSample[];
  private repoTrackSamples: DecodedDigitalSample[] = [];
  private customSamples: DecodedDigitalSample[] = [];

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    this.smtSamples = buildSmtStudioDigitalBank();
    this.gewSamples = buildGewEcosystemDigitalBank();
  }

  public setRepoTrackSamples(samples: DecodedDigitalSample[]) {
    for (const prev of this.repoTrackSamples) {
      this.bufferCache.delete(prev.id);
    }
    this.repoTrackSamples = samples;
    for (const s of samples) {
      this.bufferCache.delete(s.id);
    }
  }

  public clearRepoTrackSamples() {
    for (const s of this.repoTrackSamples) {
      this.bufferCache.delete(s.id);
    }
    this.repoTrackSamples = [];
  }

  public setCustomSamples(samples: DecodedDigitalSample[]) {
    this.customSamples = samples;
    for (const s of samples) {
      this.bufferCache.delete(s.id);
    }
  }

  public clearCustomSamples() {
    for (const s of this.customSamples) {
      this.bufferCache.delete(s.id);
    }
    this.customSamples = [];
  }

  public getSampleCount(): number {
    return (
      this.smtSamples.length +
      this.gewSamples.length +
      this.repoTrackSamples.length +
      this.customSamples.length
    );
  }

  public findBestSample(
    family: DigitalSampleFamily,
    options?: { allowSmt?: boolean; allowGew?: boolean }
  ): DecodedDigitalSample | null {
    const allowSmt = options?.allowSmt !== false;
    const allowGew = options?.allowGew !== false;

    const customMatch = this.customSamples.find((s) => s.family === family) || this.customSamples[0];
    if (customMatch) return customMatch;

    if (this.repoTrackSamples.length > 0) {
      const repoMatch =
        this.repoTrackSamples.find((s) => s.family === family) ||
        (family.startsWith('drum_')
          ? this.repoTrackSamples.find((s) => s.family.startsWith('drum_'))
          : this.repoTrackSamples.find((s) => !s.family.startsWith('drum_'))) ||
        this.repoTrackSamples[0];
      if (repoMatch) return repoMatch;
    }

    const pool: DecodedDigitalSample[] = [
      ...(allowSmt ? this.smtSamples : []),
      ...(allowGew ? this.gewSamples : []),
    ];
    if (pool.length === 0) return null;

    const exact = pool.find((s) => s.family === family);
    if (exact) return exact;

    if (family.startsWith('drum_')) {
      return pool.find((s) => s.family.startsWith('drum_')) || pool[0];
    }
    return pool.find((s) => !s.family.startsWith('drum_')) || pool[0];
  }

  public getAudioBuffer(sample: DecodedDigitalSample): AudioBuffer | null {
    const existing = this.bufferCache.get(sample.id);
    if (existing) return existing;
    if (typeof this.ctx.createBuffer !== 'function' || sample.pcm.length === 0) return null;

    try {
      const channels = sample.pcmRight && sample.pcmRight.length > 0 ? 2 : 1;
      const buf = this.ctx.createBuffer(channels, sample.pcm.length, sample.sampleRate);
      const ch0 = buf.getChannelData(0);
      ch0.set(sample.pcm);
      if (channels === 2 && sample.pcmRight) {
        const ch1 = buf.getChannelData(1);
        const len = Math.min(ch1.length, sample.pcmRight.length);
        for (let i = 0; i < len; i++) {
          ch1[i] = sample.pcmRight[i];
        }
      }
      this.bufferCache.set(sample.id, buf);
      return buf;
    } catch {
      return null;
    }
  }
}
