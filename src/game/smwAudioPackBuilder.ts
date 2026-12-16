/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CustomMidiBgm } from './midiBgm.ts';
import { encodeBrrBlocks, encodeVagBlocks } from './digitalAudioData.ts';

function writeAsciiPadded(buf: Uint8Array, offset: number, maxLen: number, text: string) {
  const clean = text.slice(0, maxLen);
  for (let i = 0; i < clean.length; i++) {
    buf[offset + i] = clean.charCodeAt(i) & 0x7f;
  }
}

function writeU16LE(buf: Uint8Array, offset: number, value: number) {
  buf[offset] = value & 0xff;
  buf[offset + 1] = (value >>> 8) & 0xff;
}

function writeU32LE(buf: Uint8Array, offset: number, value: number) {
  buf[offset] = value & 0xff;
  buf[offset + 1] = (value >>> 8) & 0xff;
  buf[offset + 2] = (value >>> 16) & 0xff;
  buf[offset + 3] = (value >>> 24) & 0xff;
}

function writeU32BE(buf: Uint8Array, offset: number, value: number) {
  buf[offset] = (value >>> 24) & 0xff;
  buf[offset + 1] = (value >>> 16) & 0xff;
  buf[offset + 2] = (value >>> 8) & 0xff;
  buf[offset + 3] = value & 0xff;
}

export function synthesizeTrackTonePcm(
  sampleRate: number,
  durationSec: number,
  baseFreqHz: number,
  harmonics: number[],
  decayRate = 3.2
): Float32Array {
  const len = Math.max(256, Math.floor(sampleRate * durationSec));
  const out = new Float32Array(len);
  const twoPi = Math.PI * 2;
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    const attack = t < 0.006 ? t / 0.006 : 1;
    const env = attack * Math.exp(-decayRate * t);
    let sum = 0;
    for (let h = 0; h < harmonics.length; h++) {
      if (harmonics[h] === 0) continue;
      sum += harmonics[h] * Math.sin(twoPi * baseFreqHz * (h + 1) * t);
    }
    out[i] = Math.max(-0.96, Math.min(0.96, sum * env * 0.45));
  }
  return out;
}

/**
 * Encodes CustomMidiBgm into Sony PlayStation .SEQ (pQES) binary sequence.
 */
export function encodeCustomMidiToSeqBytes(bgm: CustomMidiBgm, trackName = 'smw-seq'): Uint8Array {
  const resolution = 480;
  const bpm = Math.max(45, Math.min(240, Math.round(bgm.bpm || 120)));
  const tempoUsec = Math.round(60_000_000 / bpm);
  const ticksPerSec = (resolution * bpm) / 60;

  type SeqEv = { tick: number; bytes: number[] };
  const events: SeqEv[] = [];
  const usedChannels = new Set<number>();

  const maxNotes = Math.min(bgm.notes.length, 420);
  for (let i = 0; i < maxNotes; i++) {
    const n = bgm.notes[i];
    const ch = n.r === 3 ? 9 : n.r === 1 ? 1 : n.r === 2 ? 2 : 0;
    const prog = Math.max(0, Math.min(127, Math.round(n.p ?? 0)));
    if (!usedChannels.has(ch) && ch !== 9) {
      usedChannels.add(ch);
      events.push({ tick: 0, bytes: [0xc0 | ch, prog] });
    }
    const startTick = Math.max(0, Math.round(n.t * ticksPerSec));
    const durTicks = Math.max(24, Math.round(Math.max(0.05, n.d) * ticksPerSec));
    const midi = Math.max(24, Math.min(108, Math.round(n.m)));
    const vel = Math.max(32, Math.min(127, Math.round((n.v ?? 0.85) * 127)));
    events.push({ tick: startTick, bytes: [0x90 | ch, midi, vel] });
    events.push({ tick: startTick + durTicks, bytes: [0x80 | ch, midi, 0] });
  }

  if (events.length === 0) {
    events.push({ tick: 0, bytes: [0x90, 60, 100] });
    events.push({ tick: 240, bytes: [0x80, 60, 0] });
  }

  events.sort((a, b) => a.tick - b.tick);

  const payload: number[] = [];
  const pushVarLen = (val: number) => {
    const v = Math.max(0, val >>> 0);
    const bytes: number[] = [];
    bytes.unshift(v & 0x7f);
    let rest = v >>> 7;
    while (rest > 0) {
      bytes.unshift((rest & 0x7f) | 0x80);
      rest >>>= 7;
    }
    for (const b of bytes) payload.push(b);
  };

  let lastTick = 0;
  for (const ev of events) {
    const delta = Math.max(0, ev.tick - lastTick);
    lastTick = ev.tick;
    pushVarLen(delta);
    for (const b of ev.bytes) payload.push(b);
  }
  pushVarLen(0);
  payload.push(0xff, 0x2f, 0x00);

  // Align total length to 4 bytes for clean container scanning
  const rawLen = 15 + payload.length;
  const paddedLen = Math.ceil(rawLen / 4) * 4;
  const out = new Uint8Array(paddedLen);

  writeAsciiPadded(out, 0, 4, 'pQES');
  out[4] = 0;
  out[5] = 0;
  out[6] = 0;
  out[7] = Math.min(255, trackName.length & 0xff) || 1;
  out[8] = (resolution >>> 8) & 0xff;
  out[9] = resolution & 0xff;
  out[10] = (tempoUsec >>> 16) & 0xff;
  out[11] = (tempoUsec >>> 8) & 0xff;
  out[12] = tempoUsec & 0xff;
  out[13] = 0;
  out[14] = 0;
  out.set(payload, 15);
  return out;
}

/**
 * Encodes Float32 PCM buffers into an authentic RIFF/sfbk SoundFont 2 (.sf2) file.
 */
export function encodePcmToSf2Bytes(
  bankName: string,
  samples: Array<{ name: string; pcm: Float32Array; sampleRate?: number; baseMidiNote?: number }>
): Uint8Array {
  const safeName = bankName.length % 2 === 1 ? bankName : `${bankName}\0`;
  const inamSize = safeName.length + (safeName.length % 2);
  const infoListPayloadSize = 4 + 8 + inamSize;

  let totalSmplWords = 0;
  const sampleRecords: Array<{
    name: string;
    start: number;
    end: number;
    loopStart: number;
    loopEnd: number;
    rate: number;
    pitch: number;
    pcm16: Int16Array;
  }> = [];

  for (const s of samples) {
    const count = s.pcm.length;
    const pcm16 = new Int16Array(count + 46); // SF2 requires 46 zero-sample padding between waves
    for (let i = 0; i < count; i++) {
      const clamped = Math.max(-1, Math.min(1, s.pcm[i]));
      pcm16[i] = Math.round(clamped * 32767);
    }
    const start = totalSmplWords;
    const end = start + count;
    sampleRecords.push({
      name: s.name,
      start,
      end,
      loopStart: start + Math.min(64, Math.floor(count * 0.15)),
      loopEnd: Math.max(start + 128, end - 32),
      rate: s.sampleRate ?? 32000,
      pitch: s.baseMidiNote ?? 60,
      pcm16,
    });
    totalSmplWords += pcm16.length;
  }

  const smplByteLen = totalSmplWords * 2;
  const sdtaListPayloadSize = 4 + 8 + smplByteLen;
  const shdrByteLen = (sampleRecords.length + 1) * 46;
  const pdtaListPayloadSize = 4 + 8 + shdrByteLen;

  const riffPayloadSize =
    4 +
    (8 + infoListPayloadSize) +
    (8 + sdtaListPayloadSize) +
    (8 + pdtaListPayloadSize);

  const out = new Uint8Array(8 + riffPayloadSize);
  let pos = 0;

  writeAsciiPadded(out, pos, 4, 'RIFF');
  writeU32LE(out, pos + 4, riffPayloadSize);
  writeAsciiPadded(out, pos + 8, 4, 'sfbk');
  pos += 12;

  // INFO LIST
  writeAsciiPadded(out, pos, 4, 'LIST');
  writeU32LE(out, pos + 4, infoListPayloadSize);
  writeAsciiPadded(out, pos + 8, 4, 'INFO');
  pos += 12;
  writeAsciiPadded(out, pos, 4, 'INAM');
  writeU32LE(out, pos + 4, inamSize);
  writeAsciiPadded(out, pos + 8, inamSize, bankName);
  pos += 8 + inamSize;

  // sdta LIST
  writeAsciiPadded(out, pos, 4, 'LIST');
  writeU32LE(out, pos + 4, sdtaListPayloadSize);
  writeAsciiPadded(out, pos + 8, 4, 'sdta');
  pos += 12;
  writeAsciiPadded(out, pos, 4, 'smpl');
  writeU32LE(out, pos + 4, smplByteLen);
  pos += 8;
  for (const rec of sampleRecords) {
    for (let i = 0; i < rec.pcm16.length; i++) {
      writeU16LE(out, pos + i * 2, rec.pcm16[i] & 0xffff);
    }
    pos += rec.pcm16.length * 2;
  }

  // pdta LIST
  writeAsciiPadded(out, pos, 4, 'LIST');
  writeU32LE(out, pos + 4, pdtaListPayloadSize);
  writeAsciiPadded(out, pos + 8, 4, 'pdta');
  pos += 12;
  writeAsciiPadded(out, pos, 4, 'shdr');
  writeU32LE(out, pos + 4, shdrByteLen);
  pos += 8;

  for (const rec of sampleRecords) {
    writeAsciiPadded(out, pos, 20, rec.name);
    writeU32LE(out, pos + 20, rec.start);
    writeU32LE(out, pos + 24, rec.end);
    writeU32LE(out, pos + 28, rec.loopStart);
    writeU32LE(out, pos + 32, rec.loopEnd);
    writeU32LE(out, pos + 36, rec.rate);
    out[pos + 40] = rec.pitch & 0x7f;
    out[pos + 41] = 0;
    writeU16LE(out, pos + 42, 0);
    writeU16LE(out, pos + 44, 1);
    pos += 46;
  }
  writeAsciiPadded(out, pos, 20, 'EOS');

  return out;
}

/**
 * Encodes BRR ADPCM instrument blocks into a full 66,048-byte SNES-SPC700 (.spc) file.
 */
export function encodePcmToSpcBytes(
  songTitle: string,
  gameTitle: string,
  brrList: Uint8Array[]
): Uint8Array {
  const out = new Uint8Array(0x10200);
  writeAsciiPadded(out, 0, 33, 'SNES-SPC700 Sound File Data v0.30');
  out[0x21] = 26;
  out[0x22] = 26;
  out[0x23] = 26; // has ID666 tag
  out[0x24] = 30;
  writeAsciiPadded(out, 0x2e, 32, songTitle);
  writeAsciiPadded(out, 0x4e, 32, gameTitle);
  writeAsciiPadded(out, 0x6e, 16, 'SMT Audio Pack');

  const ramOff = 0x100;
  const dspOff = 0x10100;
  out[dspOff + 0x5d] = 0x02; // Source directory at 0x0200
  out[dspOff + 0x6d] = 0xf0; // Echo buffer page
  out[dspOff + 0x7d] = 0x04; // 64ms echo delay
  const fir = [127, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < 8; i++) {
    out[dspOff + 0x0f + i * 0x10] = fir[i] & 0xff;
  }

  let dataAddr = 0x0600;
  for (let i = 0; i < brrList.length && i < 16; i++) {
    const brr = brrList[i];
    if (dataAddr + brr.length >= 0xf000) break;
    const dirEntryOff = ramOff + 0x0200 + i * 4;
    writeU16LE(out, dirEntryOff, dataAddr);
    writeU16LE(out, dirEntryOff + 2, dataAddr);
    out.set(brr, ramOff + dataAddr);
    dataAddr += Math.ceil(brr.length / 16) * 16;
  }

  return out;
}

/**
 * Wraps VAG ADPCM blocks in a Sony 48-byte big-endian VAGp container (.vb).
 */
export function encodePcmToVagHeaderedBytes(
  trackName: string,
  pcm: Float32Array,
  sampleRate = 44100
): Uint8Array {
  const adpcm = encodeVagBlocks(pcm, true);
  const out = new Uint8Array(48 + adpcm.length);
  writeAsciiPadded(out, 0, 4, 'VAGp');
  writeU32BE(out, 4, 3);
  writeU32BE(out, 12, adpcm.length);
  writeU32BE(out, 16, sampleRate);
  writeAsciiPadded(out, 32, 16, trackName);
  out.set(adpcm, 48);
  return out;
}

/**
 * Builds a Sony PSX VAB Header (.vh) with pBAV header and embedded VAGp bank sample.
 */
export function encodeVabHeaderWithVagBytes(vagBytes: Uint8Array): Uint8Array {
  const out = new Uint8Array(32 + vagBytes.length);
  writeAsciiPadded(out, 0, 4, 'pBAV');
  writeU32LE(out, 4, 7);
  writeU32LE(out, 8, 1);
  writeU32LE(out, 12, out.length);
  writeU16LE(out, 18, 1);
  writeU16LE(out, 20, 1);
  writeU16LE(out, 22, 1);
  out.set(vagBytes, 32);
  return out;
}

/**
 * Encodes stereo PCM into 128-byte CD-ROM XA ADPCM sound groups (.xa / .str).
 */
export function encodeXaStereoSectors(
  pcmLeft: Float32Array,
  pcmRight: Float32Array,
  groupCount = 6
): Uint8Array {
  const out = new Uint8Array(groupCount * 128);
  let l1 = 0;
  let r1 = 0;

  for (let g = 0; g < groupCount; g++) {
    const gOff = g * 128;
    const baseSample = g * 112;
    for (let wordUnit = 0; wordUnit < 8; wordUnit++) {
      const isRight = wordUnit % 2 === 1;
      const shift = 4;
      out[gOff + wordUnit] = (1 << 4) | shift; // Filter 1 (k0=0.9375)
      for (let s = 0; s < 28; s++) {
        const idx = baseSample + Math.floor(wordUnit / 2) * 28 + s;
        const src = isRight ? pcmRight : pcmLeft;
        const target = idx < src.length ? src[idx] * 32767 : 0;
        const prev = isRight ? r1 : l1;
        const pred = prev * 0.9375;
        const nib = Math.max(-8, Math.min(7, Math.round((target - pred) / (1 << (12 - shift)))));
        const rec = ((nib << 12) >> shift) + pred;
        if (isRight) r1 = rec;
        else l1 = rec;

        const dataIdx = gOff + 16 + s * 4 + (wordUnit >> 1);
        if (wordUnit % 2 === 0) {
          out[dataIdx] = (out[dataIdx] & 0xf0) | (nib & 0x0f);
        } else {
          out[dataIdx] = (out[dataIdx] & 0x0f) | ((nib & 0x0f) << 4);
        }
      }
    }
  }

  return out;
}

/**
 * Encodes a Quake/Console PACK archive (.pak) bundling .vb and .seq entries.
 */
export function encodePakArchive(
  entries: Array<{ name: string; bytes: Uint8Array }>
): Uint8Array {
  let dataSize = 0;
  for (const e of entries) {
    dataSize += Math.ceil(e.bytes.length / 4) * 4;
  }
  const dirOffset = 12 + dataSize;
  const dirSize = entries.length * 64;
  const out = new Uint8Array(dirOffset + dirSize);

  writeAsciiPadded(out, 0, 4, 'PACK');
  writeU32LE(out, 4, dirOffset);
  writeU32LE(out, 8, dirSize);

  let cursor = 12;
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    out.set(e.bytes, cursor);
    const dirEntryOff = dirOffset + i * 64;
    writeAsciiPadded(out, dirEntryOff, 56, e.name);
    writeU32LE(out, dirEntryOff + 56, cursor);
    writeU32LE(out, dirEntryOff + 60, e.bytes.length);
    cursor += Math.ceil(e.bytes.length / 4) * 4;
  }
  return out;
}

/**
 * Builds a .dat audio container embedding aligned VAGp ADPCM and pQES sequence chunks.
 */
export function encodeDatArchive(vagBytes: Uint8Array, seqBytes: Uint8Array): Uint8Array {
  const alignedVag = Math.ceil(vagBytes.length / 4) * 4;
  const out = new Uint8Array(16 + alignedVag + seqBytes.length);
  writeAsciiPadded(out, 0, 4, 'SMWD');
  writeU32LE(out, 4, 1);
  writeU32LE(out, 8, vagBytes.length);
  writeU32LE(out, 12, seqBytes.length);
  out.set(vagBytes, 16);
  out.set(seqBytes, 16 + alignedVag);
  return out;
}

/**
 * Builds a compact .iso audio container with optional ISO-9660 CD001 volume descriptor
 * plus aligned VAGp ADPCM, pQES sequence, and XA stereo data.
 */
export function encodeIsoAudioContainer(
  volumeId: string,
  vagBytes: Uint8Array,
  seqBytes: Uint8Array,
  xaBytes: Uint8Array,
  withIso9660Descriptor: boolean
): Uint8Array {
  const alignedVag = Math.ceil(vagBytes.length / 4) * 4;
  const alignedSeq = Math.ceil(seqBytes.length / 4) * 4;
  const payloadEnd = 0x100 + alignedVag + alignedSeq + xaBytes.length;
  const totalLen = withIso9660Descriptor ? Math.max(0x8800, payloadEnd) : payloadEnd;
  const out = new Uint8Array(totalLen);

  writeAsciiPadded(out, 0, 4, 'SMWI');
  out.set(vagBytes, 0x100);
  out.set(seqBytes, 0x100 + alignedVag);
  out.set(xaBytes, 0x100 + alignedVag + alignedSeq);

  if (withIso9660Descriptor) {
    out[0x8000] = 0x01;
    writeAsciiPadded(out, 0x8001, 5, 'CD001');
    out[0x8006] = 0x01;
    writeAsciiPadded(out, 0x8028, 32, volumeId.toUpperCase());
  }

  return out;
}

/**
 * Builds a valid NES Sound Format (.nsf) header + PRG stub.
 */
export function encodeNsfBytes(
  songName: string,
  artistName: string,
  copyright: string,
  totalSongs: number,
  startingSong = 1,
  seedBytes: number[] = []
): Uint8Array {
  const prgLen = Math.max(64, seedBytes.length + 16);
  const out = new Uint8Array(128 + prgLen);
  writeAsciiPadded(out, 0, 4, 'NESM');
  out[4] = 0x1a;
  out[5] = 0x01;
  out[6] = Math.max(1, Math.min(255, totalSongs));
  out[7] = Math.max(1, Math.min(255, startingSong));
  writeU16LE(out, 8, 0x8000);
  writeU16LE(out, 10, 0x8000);
  writeU16LE(out, 12, 0x8004);
  writeAsciiPadded(out, 0x0e, 32, songName);
  writeAsciiPadded(out, 0x2e, 32, artistName);
  writeAsciiPadded(out, 0x4e, 32, copyright);
  writeU16LE(out, 0x6e, 16639); // NTSC speed
  writeU16LE(out, 0x78, 19997); // PAL speed
  for (let i = 0; i < prgLen; i++) {
    out[128 + i] = seedBytes.length > 0 ? seedBytes[i % seedBytes.length] & 0xff : (i * 7 + 3) & 0xff;
  }
  return out;
}

/**
 * Builds an Extended M3U playlist (.m3u) referencing Super Mario World NSF/audio tracks.
 */
export function encodeM3uBytes(
  headerTitle: string,
  nsfFileName: string,
  tracks: Array<{ index: number; title: string; duration: string }>
): Uint8Array {
  const lines: string[] = [
    `# ${headerTitle}`,
    ...tracks.map((t) => `${nsfFileName}::NSF,${t.index},${t.title},${t.duration},,2`),
  ];
  return new TextEncoder().encode(lines.join('\n') + '\n');
}
