/**
 * Generates and populates Super Mario World digital audio repository folders
 * across all supported extensions:
 * .spc, .brr, .sf2, .xa, .str, .dat, .pak, .iso, .vb, .seq, .vh, .nsf, .m3u
 * without overwriting user-supplied files.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parseMidiFileRichBgm } from '../src/game/midiBgm.ts';
import {
  encodeBrrBlocks,
  loadDigitalAudioPayload,
  parseSpcFile,
} from '../src/game/digitalAudioData.ts';
import {
  encodeCustomMidiToSeqBytes,
  encodeDatArchive,
  encodeIsoAudioContainer,
  encodeM3uBytes,
  encodeNsfBytes,
  encodePakArchive,
  encodePcmToSf2Bytes,
  encodePcmToSpcBytes,
  encodePcmToVagHeaderedBytes,
  encodeVabHeaderWithVagBytes,
  encodeXaStereoSectors,
  synthesizeTrackTonePcm,
} from '../src/game/smwAudioPackBuilder.ts';

interface SmwTrackSpec {
  stem: string;
  title: string;
  freqHz: number;
  harmonics: number[];
  decay: number;
  withIso9660?: boolean;
}

const SMW_TRACKS: SmwTrackSpec[] = [
  { stem: 'overworld', title: 'Overworld Theme', freqHz: 261.63, harmonics: [1, 0.55, 0.35, 0.18], decay: 2.8, withIso9660: true },
  { stem: 'underground', title: 'Subterranean Cave', freqHz: 196.0, harmonics: [1, 0.25, 0.5, 0.12], decay: 3.4 },
  { stem: 'underwater', title: 'Swimming Waltz', freqHz: 329.63, harmonics: [1, 0.45, 0.18, 0.08], decay: 2.2 },
  { stem: 'castle', title: 'Bowser Castle & Fortress', freqHz: 146.83, harmonics: [1, 0.85, 0.65, 0.42, 0.2], decay: 3.0, withIso9660: true },
  { stem: 'ghost_house', title: 'Haunted Ghost House', freqHz: 220.0, harmonics: [1, 0.2, 0.45, 0.3, 0.15], decay: 2.4, withIso9660: true },
  { stem: 'sky', title: 'Athletic Sky Theme', freqHz: 392.0, harmonics: [1, 0.6, 0.3, 0.15], decay: 3.5 },
  { stem: 'forest', title: 'Forest of Illusion', freqHz: 246.94, harmonics: [1, 0.48, 0.26, 0.12], decay: 2.7 },
  { stem: 'star_world', title: 'Star World Special', freqHz: 440.0, harmonics: [1, 0.35, 0.25, 0.14], decay: 2.1, withIso9660: true },
  { stem: 'bonus', title: 'Bonus Game & Switch Palace', freqHz: 349.23, harmonics: [1, 0.52, 0.22, 0.1], decay: 3.2 },
  { stem: 'starman', title: 'Invincible Starman', freqHz: 523.25, harmonics: [1, 0.72, 0.45, 0.24], decay: 3.8 },
  { stem: 'credits', title: 'Ending & Credits', freqHz: 293.66, harmonics: [1, 0.62, 0.4, 0.22, 0.1], decay: 2.0 },
  { stem: 'stage_clear', title: 'Course Clear Fanfare', freqHz: 329.63, harmonics: [1, 0.75, 0.42, 0.2], decay: 3.0 },
  { stem: 'keyhole_clear', title: 'Secret Keyhole Fanfare', freqHz: 369.99, harmonics: [1, 0.68, 0.38, 0.18], decay: 3.0 },
  { stem: 'death', title: 'Player Down', freqHz: 233.08, harmonics: [1, 0.5, 0.25, 0.12], decay: 4.0 },
  { stem: 'game_over', title: 'Game Over', freqHz: 174.61, harmonics: [1, 0.4, 0.32, 0.16], decay: 2.6 },
  { stem: '1up', title: '1-UP Bonus Jingle', freqHz: 587.33, harmonics: [1, 0.3, 0.2, 0.1], decay: 3.5 },
];

const BASE_GAME_DIR = path.resolve(process.cwd(), 'src/game');
const MIDI_DIR = path.join(BASE_GAME_DIR, 'midiLevels');

function readRepoMidiOrFallback(stem: string) {
  const candidates = [
    path.join(MIDI_DIR, `${stem}.mid`),
    path.join(MIDI_DIR, `${stem}.mid.mid`),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      const parsed = parseMidiFileRichBgm(new Uint8Array(fs.readFileSync(p)), path.basename(p));
      if (parsed && parsed.notes.length > 0) return parsed;
    }
  }
  return {
    name: stem,
    bpm: 120,
    durationSec: 1.5,
    notes: [
      { t: 0, d: 0.25, m: 60, v: 0.9, r: 0 as const, p: 0 },
      { t: 0.25, d: 0.25, m: 64, v: 0.9, r: 0 as const, p: 0 },
      { t: 0.5, d: 0.25, m: 67, v: 0.9, r: 0 as const, p: 0 },
      { t: 0.75, d: 0.5, m: 72, v: 0.95, r: 0 as const, p: 0 },
    ],
    experimental: true as const,
  };
}

function getRealSpcSamplesOrSynthesize(spec: SmwTrackSpec) {
  const spcPath = path.join(BASE_GAME_DIR, 'spcLevels', `${spec.stem}.spc`);
  if (fs.existsSync(spcPath)) {
    const parsed = parseSpcFile(new Uint8Array(fs.readFileSync(spcPath)), `${spec.stem}.spc`);
    if (parsed.samples.length > 0) {
      return parsed.samples.slice(0, 4).map((s) => ({
        name: s.name,
        pcm: s.pcm.slice(0, 1024),
        sampleRate: s.sampleRate,
        baseMidiNote: s.baseMidiNote,
      }));
    }
  }
  return [
    {
      name: `${spec.stem}_lead`,
      pcm: synthesizeTrackTonePcm(32000, 0.032, spec.freqHz, spec.harmonics, spec.decay),
      sampleRate: 32000,
      baseMidiNote: 60,
    },
    {
      name: `${spec.stem}_bass`,
      pcm: synthesizeTrackTonePcm(32000, 0.032, spec.freqHz * 0.5, [1, 0.7, 0.3], spec.decay * 1.2),
      sampleRate: 32000,
      baseMidiNote: 48,
    },
  ];
}

function writeIfMissing(targetPath: string, bytes: Uint8Array): boolean {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  if (fs.existsSync(targetPath)) {
    return false;
  }
  fs.writeFileSync(targetPath, bytes);
  return true;
}

let createdCount = 0;
let verifiedCount = 0;

for (const spec of SMW_TRACKS) {
  const midiBgm = readRepoMidiOrFallback(spec.stem);
  const sampleBank = getRealSpcSamplesOrSynthesize(spec);
  const leadPcm = sampleBank[0].pcm;
  const bassPcm = sampleBank[1]?.pcm ?? leadPcm;

  // 1. .brr
  const brrBytes = encodeBrrBlocks(leadPcm, { loop: true, filter: 1 });
  const brrPath = path.join(BASE_GAME_DIR, 'brrLevels', `${spec.stem}.brr`);
  if (writeIfMissing(brrPath, brrBytes)) createdCount++;

  // 2. .spc (skip if already exists, e.g. user-supplied overworld/underwater/ghost_house/bonus/starman)
  const spcPath = path.join(BASE_GAME_DIR, 'spcLevels', `${spec.stem}.spc`);
  if (!fs.existsSync(spcPath)) {
    const spcBytes = encodePcmToSpcBytes(
      spec.title,
      'Super Mario World',
      sampleBank.map((s) => encodeBrrBlocks(s.pcm, { loop: true, filter: 1 }))
    );
    fs.writeFileSync(spcPath, spcBytes);
    createdCount++;
  }

  // 3. .sf2
  const sf2Bytes = encodePcmToSf2Bytes(`Super Mario World - ${spec.title}`, sampleBank);
  const sf2Path = path.join(BASE_GAME_DIR, 'sf2Levels', `${spec.stem}.sf2`);
  if (writeIfMissing(sf2Path, sf2Bytes)) createdCount++;

  // 4. .seq (pQES compiled directly from repo MIDI!)
  const seqBytes = encodeCustomMidiToSeqBytes(midiBgm, spec.stem);
  const seqPath = path.join(BASE_GAME_DIR, 'seqLevels', `${spec.stem}.seq`);
  if (writeIfMissing(seqPath, seqBytes)) createdCount++;

  // 5. .vb (VAGp ADPCM)
  const vbBytes = encodePcmToVagHeaderedBytes(spec.stem, leadPcm, 44100);
  const vbPath = path.join(BASE_GAME_DIR, 'vbLevels', `${spec.stem}.vb`);
  if (writeIfMissing(vbPath, vbBytes)) createdCount++;

  // 6. .vh (VAB Header + VAGp)
  const vhBytes = encodeVabHeaderWithVagBytes(vbBytes);
  const vhPath = path.join(BASE_GAME_DIR, 'vhLevels', `${spec.stem}.vh`);
  if (writeIfMissing(vhPath, vhBytes)) createdCount++;

  // 7. .xa & .str (CD-ROM XA ADPCM stereo sound groups)
  const xaBytes = encodeXaStereoSectors(leadPcm, bassPcm, 6);
  const xaPath = path.join(BASE_GAME_DIR, 'xaLevels', `${spec.stem}.xa`);
  if (writeIfMissing(xaPath, xaBytes)) createdCount++;

  const strBytes = encodeXaStereoSectors(bassPcm, leadPcm, 6);
  const strPath = path.join(BASE_GAME_DIR, 'strLevels', `${spec.stem}.str`);
  if (writeIfMissing(strPath, strBytes)) createdCount++;

  // 8. .dat
  const datBytes = encodeDatArchive(vbBytes, seqBytes);
  const datPath = path.join(BASE_GAME_DIR, 'datLevels', `${spec.stem}.dat`);
  if (writeIfMissing(datPath, datBytes)) createdCount++;

  // 9. .pak
  const pakBytes = encodePakArchive([
    { name: `${spec.stem}.vb`, bytes: vbBytes },
    { name: `${spec.stem}.seq`, bytes: seqBytes },
  ]);
  const pakPath = path.join(BASE_GAME_DIR, 'pakLevels', `${spec.stem}.pak`);
  if (writeIfMissing(pakPath, pakBytes)) createdCount++;

  // 10. .iso
  const isoBytes = encodeIsoAudioContainer(
    `SMW_${spec.stem}`,
    vbBytes,
    seqBytes,
    xaBytes,
    Boolean(spec.withIso9660)
  );
  const isoPath = path.join(BASE_GAME_DIR, 'isoLevels', `${spec.stem}.iso`);
  if (writeIfMissing(isoPath, isoBytes)) createdCount++;

  // Verify every format parses cleanly
  for (const checkPath of [
    brrPath,
    spcPath,
    sf2Path,
    seqPath,
    vbPath,
    vhPath,
    xaPath,
    strPath,
    datPath,
    pakPath,
    isoPath,
  ]) {
    const raw = new Uint8Array(fs.readFileSync(checkPath));
    const parsed = loadDigitalAudioPayload(raw, path.basename(checkPath));
    assert.ok(parsed.samples.length > 0, `Falha ao validar ${checkPath}`);
    verifiedCount++;
  }
}

// 11. Root .nsf and .m3u for Super Mario World
const nsfName = 'Super Mario World (1990)(Nintendo EAD)(Nintendo).nsf';
const m3uName = 'Super Mario World (1990)(Nintendo EAD)(Nintendo).m3u';
const nsfPath = path.join(BASE_GAME_DIR, nsfName);
const m3uPath = path.join(BASE_GAME_DIR, m3uName);

const nsfBytes = encodeNsfBytes(
  'Super Mario World',
  'Koji Kondo',
  '1990 Nintendo',
  SMW_TRACKS.length,
  1,
  SMW_TRACKS.map((t) => Math.round(t.freqHz) & 0xff)
);
if (writeIfMissing(nsfPath, nsfBytes)) createdCount++;

const m3uBytes = encodeM3uBytes(
  'Super Mario World (1990)(Nintendo EAD)(Nintendo)',
  nsfName,
  SMW_TRACKS.map((t, idx) => ({
    index: idx + 1,
    title: t.title,
    duration: '1:30',
  }))
);
if (writeIfMissing(m3uPath, m3uBytes)) createdCount++;

assert.ok(loadDigitalAudioPayload(new Uint8Array(fs.readFileSync(nsfPath)), nsfName).nsfMeta?.totalSongs === SMW_TRACKS.length);
assert.ok((loadDigitalAudioPayload(new Uint8Array(fs.readFileSync(m3uPath)), m3uName).containerEntries?.length ?? 0) === SMW_TRACKS.length);
verifiedCount += 2;

console.log(`SMW Audio Pack pronto: ${createdCount} novos arquivos criados, ${verifiedCount} arquivos validados em 13 formatos.`);
