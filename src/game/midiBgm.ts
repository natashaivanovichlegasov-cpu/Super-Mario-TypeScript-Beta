/**
 * Standard MIDI File (.mid / .midi) parser & lightweight retro BGM converter (Beta / Experimental).
 * Parses SMF Format 0 / 1 / 2 binary buffers into a compact, loopable Web Audio note sequence.
 */

export interface MidiBgmNote {
  /** Note start offset in seconds from loop start */
  t: number;
  /** Note duration in seconds */
  d: number;
  /** MIDI note number (12..108) */
  m: number;
  /** Normalized velocity (0.15..1.0) */
  v: number;
  /** Voice role: 0 = lead (square), 1 = bass (triangle), 2 = harmony (pulse/triangle) */
  r: 0 | 1 | 2;
}

export interface CustomMidiBgm {
  name: string;
  durationSec: number;
  bpm: number;
  notes: MidiBgmNote[];
  experimental: true;
}

export const MIDI_MAX_FILE_BYTES = 512 * 1024; // 512 KB cap
export const MIDI_MAX_NOTES = 1800;
export const MIDI_MAX_DURATION_SEC = 240;

interface TempoSegment {
  tick: number;
  usPerQuarter: number;
  secAtTick: number;
}

interface RawMidiNoteEvent {
  tick: number;
  durTicks: number;
  note: number;
  velocity: number;
  channel: number;
}

function readUint16BE(bytes: Uint8Array, offset: number): number {
  return ((bytes[offset] ?? 0) << 8) | (bytes[offset + 1] ?? 0);
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    (((bytes[offset] ?? 0) << 24) >>> 0) +
    ((bytes[offset + 1] ?? 0) << 16) +
    ((bytes[offset + 2] ?? 0) << 8) +
    (bytes[offset + 3] ?? 0)
  );
}

function readVlq(bytes: Uint8Array, startOffset: number, limit: number): { value: number; nextOffset: number } {
  let value = 0;
  let offset = startOffset;
  let count = 0;
  while (offset < limit && count < 4) {
    const b = bytes[offset++];
    value = (value << 7) | (b & 0x7f);
    count++;
    if ((b & 0x80) === 0) break;
  }
  return { value, nextOffset: offset };
}

export function midiNoteToFreq(midiNote: number): number {
  const clamped = Math.max(12, Math.min(108, midiNote));
  return 440 * Math.pow(2, (clamped - 69) / 12);
}

export function parseMidiFileToCustomBgm(
  input: ArrayBuffer | Uint8Array,
  filename: string = 'musica.mid'
): CustomMidiBgm {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.byteLength < 14) {
    throw new Error('Arquivo MIDI muito pequeno ou inválido.');
  }
  if (bytes.byteLength > MIDI_MAX_FILE_BYTES) {
    throw new Error('Arquivo MIDI excede o limite de 512 KB.');
  }

  // Validate MThd header
  if (
    bytes[0] !== 0x4d || // M
    bytes[1] !== 0x54 || // T
    bytes[2] !== 0x68 || // h
    bytes[3] !== 0x64    // d
  ) {
    throw new Error('Cabeçalho MIDI inválido (esperado MThd).');
  }

  const headerLen = readUint32BE(bytes, 4);
  if (headerLen < 6 || 8 + headerLen > bytes.byteLength) {
    throw new Error('Tamanho de cabeçalho MThd inválido.');
  }

  const format = readUint16BE(bytes, 8);
  if (format > 2) {
    throw new Error(`Formato MIDI não suportado (${format}).`);
  }
  const numTracks = readUint16BE(bytes, 10);
  const division = readUint16BE(bytes, 12);

  const isSmpte = (division & 0x8000) !== 0;
  let ticksPerQuarter = 480;
  let smpteTicksPerSec = 0;
  if (isSmpte) {
    const rawFps = (division >> 8) & 0xff;
    const signedFps = rawFps > 127 ? rawFps - 256 : rawFps;
    const fps = Math.abs(signedFps) === 29 ? 29.97 : Math.max(24, Math.abs(signedFps) || 25);
    const subframes = Math.max(1, division & 0xff);
    smpteTicksPerSec = fps * subframes;
  } else {
    ticksPerQuarter = Math.max(1, division || 480);
  }

  let cursor = 8 + headerLen;
  const tempoEvents: { tick: number; usPerQuarter: number }[] = [{ tick: 0, usPerQuarter: 500000 }];
  const melodicRawNotes: RawMidiNoteEvent[] = [];
  const drumFallbackNotes: RawMidiNoteEvent[] = [];
  let maxTrackEndTick = 0;
  let tracksParsed = 0;
  let discoveredTitle = '';

  while (cursor + 8 <= bytes.byteLength && tracksParsed < Math.max(1, numTracks)) {
    const isMTrk =
      bytes[cursor] === 0x4d &&
      bytes[cursor + 1] === 0x54 &&
      bytes[cursor + 2] === 0x72 &&
      bytes[cursor + 3] === 0x6b;
    const chunkLen = readUint32BE(bytes, cursor + 4);
    const chunkStart = cursor + 8;
    const chunkEnd = Math.min(bytes.byteLength, chunkStart + chunkLen);

    if (!isMTrk) {
      cursor = chunkEnd;
      continue;
    }

    tracksParsed++;
    let pos = chunkStart;
    let absTick = 0;
    let runningStatus = 0;
    const activeNotes = new Map<string, { startTick: number; velocity: number; channel: number; note: number }>();

    while (pos < chunkEnd) {
      const delta = readVlq(bytes, pos, chunkEnd);
      absTick += delta.value;
      pos = delta.nextOffset;
      if (pos >= chunkEnd) break;

      let status = bytes[pos];
      if (status < 0x80) {
        if (runningStatus < 0x80 || runningStatus >= 0xf0) {
          // Cannot recover without a valid running status
          break;
        }
        status = runningStatus;
      } else {
        pos++;
        if (status < 0xf0) {
          runningStatus = status;
        } else {
          runningStatus = 0;
        }
      }

      if (status === 0xff) {
        if (pos >= chunkEnd) break;
        const metaType = bytes[pos++];
        const metaLenInfo = readVlq(bytes, pos, chunkEnd);
        const metaLen = metaLenInfo.value;
        pos = metaLenInfo.nextOffset;
        const metaEnd = Math.min(chunkEnd, pos + metaLen);

        if (metaType === 0x51 && metaEnd - pos >= 3) {
          const usPerQuarter =
            ((bytes[pos] ?? 0) << 16) | ((bytes[pos + 1] ?? 0) << 8) | (bytes[pos + 2] ?? 0);
          if (usPerQuarter > 0) {
            tempoEvents.push({ tick: absTick, usPerQuarter });
          }
        } else if (metaType === 0x03 && !discoveredTitle && metaEnd > pos) {
          const textBytes = bytes.slice(pos, Math.min(metaEnd, pos + 48));
          const decoded = Array.from(textBytes)
            .filter(b => b >= 32 && b < 127)
            .map(b => String.fromCharCode(b))
            .join('')
            .trim();
          if (decoded) {
            discoveredTitle = decoded;
          }
        } else if (metaType === 0x2f) {
          pos = metaEnd;
          break;
        }
        pos = metaEnd;
      } else if (status === 0xf0 || status === 0xf7) {
        const syxInfo = readVlq(bytes, pos, chunkEnd);
        pos = Math.min(chunkEnd, syxInfo.nextOffset + syxInfo.value);
      } else if (status >= 0xf1 && status <= 0xfe) {
        if (status === 0xf2) pos = Math.min(chunkEnd, pos + 2);
        else if (status === 0xf3) pos = Math.min(chunkEnd, pos + 1);
      } else {
        const eventType = status & 0xf0;
        const channel = status & 0x0f;
        const paramCount = eventType === 0xc0 || eventType === 0xd0 ? 1 : 2;
        if (pos + paramCount > chunkEnd) break;

        const d1 = bytes[pos++];
        const d2 = paramCount === 2 ? bytes[pos++] : 0;

        if (eventType === 0x90 && d2 > 0) {
          const key = `${channel}:${d1}`;
          const prev = activeNotes.get(key);
          if (prev) {
            const durTicks = Math.max(1, absTick - prev.startTick);
            const rec: RawMidiNoteEvent = {
              tick: prev.startTick,
              durTicks,
              note: prev.note,
              velocity: prev.velocity,
              channel: prev.channel,
            };
            if (prev.channel === 9) drumFallbackNotes.push(rec);
            else melodicRawNotes.push(rec);
          }
          activeNotes.set(key, { startTick: absTick, velocity: d2, channel, note: d1 });
        } else if (eventType === 0x80 || (eventType === 0x90 && d2 === 0)) {
          const key = `${channel}:${d1}`;
          const prev = activeNotes.get(key);
          if (prev) {
            activeNotes.delete(key);
            const durTicks = Math.max(1, absTick - prev.startTick);
            const rec: RawMidiNoteEvent = {
              tick: prev.startTick,
              durTicks,
              note: prev.note,
              velocity: prev.velocity,
              channel: prev.channel,
            };
            if (prev.channel === 9) drumFallbackNotes.push(rec);
            else melodicRawNotes.push(rec);
          }
        }
      }
    }

    if (absTick > maxTrackEndTick) {
      maxTrackEndTick = absTick;
    }

    // Close any dangling NoteOn events at track end
    activeNotes.forEach(prev => {
      const durTicks = Math.max(Math.round(ticksPerQuarter * 0.25), absTick - prev.startTick);
      const rec: RawMidiNoteEvent = {
        tick: prev.startTick,
        durTicks,
        note: prev.note,
        velocity: prev.velocity,
        channel: prev.channel,
      };
      if (prev.channel === 9) drumFallbackNotes.push(rec);
      else melodicRawNotes.push(rec);
    });

    cursor = chunkEnd;
  }

  const chosenRaw = melodicRawNotes.length > 0 ? melodicRawNotes : drumFallbackNotes;
  if (chosenRaw.length === 0) {
    throw new Error('O arquivo MIDI não contém notas musicais reproduzíveis.');
  }

  // Build sorted tempo map
  tempoEvents.sort((a, b) => a.tick - b.tick);
  const mergedTempos: { tick: number; usPerQuarter: number }[] = [];
  for (const ev of tempoEvents) {
    const last = mergedTempos[mergedTempos.length - 1];
    if (last && last.tick === ev.tick) {
      last.usPerQuarter = ev.usPerQuarter;
    } else {
      mergedTempos.push({ ...ev });
    }
  }

  const tempoSegments: TempoSegment[] = [];
  let accumSec = 0;
  for (let i = 0; i < mergedTempos.length; i++) {
    const seg = mergedTempos[i];
    if (i > 0) {
      const prev = mergedTempos[i - 1];
      const dtTicks = seg.tick - prev.tick;
      accumSec += isSmpte
        ? dtTicks / smpteTicksPerSec
        : (dtTicks / ticksPerQuarter) * (prev.usPerQuarter / 1_000_000);
    }
    tempoSegments.push({
      tick: seg.tick,
      usPerQuarter: seg.usPerQuarter,
      secAtTick: accumSec,
    });
  }

  const ticksToSec = (targetTick: number): number => {
    let seg = tempoSegments[0];
    for (let i = 1; i < tempoSegments.length; i++) {
      if (tempoSegments[i].tick <= targetTick) {
        seg = tempoSegments[i];
      } else {
        break;
      }
    }
    const dt = Math.max(0, targetTick - seg.tick);
    return (
      seg.secAtTick +
      (isSmpte ? dt / smpteTicksPerSec : (dt / ticksPerQuarter) * (seg.usPerQuarter / 1_000_000))
    );
  };

  // Shift start so leading silence before first note is trimmed cleanly
  chosenRaw.sort((a, b) => a.tick - b.tick || b.note - a.note);
  const firstNoteSec = ticksToSec(chosenRaw[0].tick);

  const notes: MidiBgmNote[] = [];
  let maxEndSec = 0;

  for (const raw of chosenRaw) {
    if (notes.length >= MIDI_MAX_NOTES) break;
    const t0 = Math.max(0, ticksToSec(raw.tick) - firstNoteSec);
    if (t0 >= MIDI_MAX_DURATION_SEC) break;
    const t1 = Math.max(t0 + 0.04, ticksToSec(raw.tick + raw.durTicks) - firstNoteSec);
    const dur = Math.max(0.04, Math.min(8, t1 - t0));
    const m = Math.max(12, Math.min(108, Math.round(raw.note)));
    const v = Number(Math.max(0.15, Math.min(1, raw.velocity / 127)).toFixed(2));
    const r: 0 | 1 | 2 = m < 52 ? 1 : raw.channel % 2 === 0 ? 0 : 2;

    notes.push({
      t: Number(t0.toFixed(3)),
      d: Number(dur.toFixed(3)),
      m,
      v,
      r,
    });
    if (t0 + dur > maxEndSec) {
      maxEndSec = t0 + dur;
    }
  }

  const trackEndSec = Math.max(0, ticksToSec(maxTrackEndTick) - firstNoteSec);
  const durationSec = Number(
    Math.max(0.5, Math.min(MIDI_MAX_DURATION_SEC, Math.max(maxEndSec, Math.min(maxEndSec + 0.5, trackEndSec)))).toFixed(3)
  );

  const primaryUs = mergedTempos[mergedTempos.length > 1 ? 1 : 0]?.usPerQuarter || 500000;
  const bpm = Math.max(20, Math.min(400, Math.round(60_000_000 / primaryUs)));

  const cleanFileName = filename.replace(/\.(mid|midi)$/i, '').trim();
  const displayName = (cleanFileName || discoveredTitle || 'MIDI BGM').slice(0, 64);

  return {
    name: displayName,
    durationSec,
    bpm,
    notes,
    experimental: true,
  };
}

export function sanitizeCustomMidiBgm(raw: unknown): CustomMidiBgm | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.notes) || obj.notes.length === 0) return undefined;

  const cleanNotes: MidiBgmNote[] = [];
  let maxEnd = 0;
  for (const item of obj.notes.slice(0, MIDI_MAX_NOTES)) {
    if (!item || typeof item !== 'object') continue;
    const n = item as Record<string, unknown>;
    if (typeof n.t !== 'number' || !Number.isFinite(n.t)) continue;
    if (typeof n.d !== 'number' || !Number.isFinite(n.d)) continue;
    if (typeof n.m !== 'number' || !Number.isFinite(n.m)) continue;
    const t = Number(Math.max(0, Math.min(MIDI_MAX_DURATION_SEC, n.t)).toFixed(3));
    const d = Number(Math.max(0.04, Math.min(8, n.d)).toFixed(3));
    const m = Math.max(12, Math.min(108, Math.round(n.m)));
    const v =
      typeof n.v === 'number' && Number.isFinite(n.v)
        ? Number(Math.max(0.15, Math.min(1, n.v)).toFixed(2))
        : 0.75;
    const r: 0 | 1 | 2 = n.r === 1 ? 1 : n.r === 2 ? 2 : 0;
    cleanNotes.push({ t, d, m, v, r });
    if (t + d > maxEnd) maxEnd = t + d;
  }

  if (cleanNotes.length === 0) return undefined;
  cleanNotes.sort((a, b) => a.t - b.t);

  const rawDuration =
    typeof obj.durationSec === 'number' && Number.isFinite(obj.durationSec)
      ? obj.durationSec
      : maxEnd;
  const durationSec = Number(Math.max(0.5, Math.min(MIDI_MAX_DURATION_SEC, Math.max(maxEnd, rawDuration))).toFixed(3));
  const rawBpm = typeof obj.bpm === 'number' && Number.isFinite(obj.bpm) ? obj.bpm : 120;
  const bpm = Math.max(20, Math.min(400, Math.round(rawBpm)));
  const rawName = typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : 'MIDI BGM';

  return {
    name: rawName.slice(0, 64),
    durationSec,
    bpm,
    notes: cleanNotes,
    experimental: true,
  };
}

/**
 * Generates a compact valid Standard MIDI Format 0 binary buffer (useful for testing & preview).
 */
export function buildTestStandardMidiBytes(
  notes: { deltaTicks: number; midiNote: number; durationTicks: number; velocity?: number; channel?: number }[],
  bpm: number = 120,
  ticksPerQuarter: number = 120
): Uint8Array {
  const usPerQuarter = Math.max(100000, Math.round(60_000_000 / Math.max(20, bpm)));
  const trackBytes: number[] = [];

  const pushVlq = (val: number) => {
    const v = Math.max(0, Math.floor(val));
    const stack: number[] = [v & 0x7f];
    let rem = v >> 7;
    while (rem > 0) {
      stack.push((rem & 0x7f) | 0x80);
      rem >>= 7;
    }
    for (let i = stack.length - 1; i >= 0; i--) {
      trackBytes.push(stack[i]);
    }
  };

  // Tempo meta event at tick 0
  pushVlq(0);
  trackBytes.push(0xff, 0x51, 0x03, (usPerQuarter >> 16) & 0xff, (usPerQuarter >> 8) & 0xff, usPerQuarter & 0xff);

  // Convert note entries into NoteOn/NoteOff events sorted by tick
  interface Ev {
    tick: number;
    status: number;
    d1: number;
    d2: number;
  }
  const evs: Ev[] = [];
  let cursorTick = 0;
  for (const n of notes) {
    cursorTick += Math.max(0, n.deltaTicks);
    const ch = (n.channel ?? 0) & 0x0f;
    const vel = Math.max(1, Math.min(127, n.velocity ?? 96));
    evs.push({ tick: cursorTick, status: 0x90 | ch, d1: n.midiNote & 0x7f, d2: vel });
    evs.push({
      tick: cursorTick + Math.max(1, n.durationTicks),
      status: 0x80 | ch,
      d1: n.midiNote & 0x7f,
      d2: 0,
    });
  }
  evs.sort((a, b) => a.tick - b.tick);

  let prevTick = 0;
  for (const ev of evs) {
    pushVlq(ev.tick - prevTick);
    prevTick = ev.tick;
    trackBytes.push(ev.status, ev.d1, ev.d2);
  }

  // End of Track
  pushVlq(0);
  trackBytes.push(0xff, 0x2f, 0x00);

  const out = new Uint8Array(14 + 8 + trackBytes.length);
  // MThd
  out.set([0x4d, 0x54, 0x68, 0x64, 0x00, 0x00, 0x00, 0x06, 0x00, 0x00, 0x00, 0x01], 0);
  out[12] = (ticksPerQuarter >> 8) & 0xff;
  out[13] = ticksPerQuarter & 0xff;
  // MTrk
  out.set([0x4d, 0x54, 0x72, 0x6b], 14);
  const len = trackBytes.length;
  out[18] = (len >>> 24) & 0xff;
  out[19] = (len >>> 16) & 0xff;
  out[20] = (len >>> 8) & 0xff;
  out[21] = len & 0xff;
  out.set(trackBytes, 22);
  return out;
}

/**
 * Compiles a CustomMidiBgm JSON structure into a full Standard MIDI File (SMF Format 0)
 * binary buffer (.mid / .midi) preserving track title, BPM tempo, duration, channels and notes.
 */
export function compileCustomMidiBgmToStandardMidiBytes(rawBgm: CustomMidiBgm): Uint8Array {
  const bgm = sanitizeCustomMidiBgm(rawBgm);
  if (!bgm) {
    throw new Error('Dados MIDI JSON inválidos ou sem notas para compilar em .midi.');
  }

  const ticksPerQuarter = 480;
  const bpm = Math.max(20, Math.min(400, Math.round(bgm.bpm || 120)));
  const usPerQuarter = Math.max(150000, Math.min(3_000_000, Math.round(60_000_000 / bpm)));
  const secToTicks = (sec: number): number =>
    Math.max(0, Math.round((sec * bpm * ticksPerQuarter) / 60));

  const trackBytes: number[] = [];
  const pushVlq = (val: number) => {
    const v = Math.max(0, Math.floor(val));
    const stack: number[] = [v & 0x7f];
    let rem = v >> 7;
    while (rem > 0) {
      stack.push((rem & 0x7f) | 0x80);
      rem >>= 7;
    }
    for (let i = stack.length - 1; i >= 0; i--) {
      trackBytes.push(stack[i]);
    }
  };

  // Sequence / Track Name meta event (0xFF 0x03)
  const titleAscii = Array.from(bgm.name || 'MIDI BGM')
    .map(ch => ch.charCodeAt(0))
    .filter(code => code >= 32 && code < 127)
    .slice(0, 48);
  if (titleAscii.length > 0) {
    pushVlq(0);
    trackBytes.push(0xff, 0x03);
    pushVlq(titleAscii.length);
    trackBytes.push(...titleAscii);
  }

  // Tempo meta event (0xFF 0x51 0x03)
  pushVlq(0);
  trackBytes.push(
    0xff,
    0x51,
    0x03,
    (usPerQuarter >> 16) & 0xff,
    (usPerQuarter >> 8) & 0xff,
    usPerQuarter & 0xff
  );

  // Retro chiptune Program Changes per channel: Lead (Square), Bass (Synth Bass), Harmony (Saw)
  pushVlq(0);
  trackBytes.push(0xc0, 80);
  pushVlq(0);
  trackBytes.push(0xc1, 38);
  pushVlq(0);
  trackBytes.push(0xc2, 81);

  interface MidiTickEvent {
    tick: number;
    order: number; // 0 = NoteOff, 1 = NoteOn (avoids zero-gap note cancellation)
    status: number;
    d1: number;
    d2: number;
  }

  const events: MidiTickEvent[] = [];
  let maxEndTick = secToTicks(bgm.durationSec);

  for (const n of bgm.notes) {
    const ch = n.r === 1 ? 1 : n.r === 2 ? 2 : 0;
    const midiNote = Math.max(12, Math.min(108, Math.round(n.m)));
    const vel = Math.max(1, Math.min(127, Math.round((n.v ?? 0.75) * 127)));
    const startTick = secToTicks(n.t);
    const durTicks = Math.max(12, secToTicks(n.d));
    const endTick = startTick + durTicks;
    if (endTick > maxEndTick) {
      maxEndTick = endTick;
    }

    events.push({ tick: startTick, order: 1, status: 0x90 | ch, d1: midiNote, d2: vel });
    events.push({ tick: endTick, order: 0, status: 0x80 | ch, d1: midiNote, d2: 0 });
  }

  events.sort((a, b) => a.tick - b.tick || a.order - b.order || a.d1 - b.d1);

  let prevTick = 0;
  for (const ev of events) {
    const delta = Math.max(0, ev.tick - prevTick);
    pushVlq(delta);
    prevTick = ev.tick;
    trackBytes.push(ev.status, ev.d1, ev.d2);
  }

  // End of Track meta event (0xFF 0x2F 0x00)
  const eotDelta = Math.max(0, maxEndTick - prevTick);
  pushVlq(eotDelta);
  trackBytes.push(0xff, 0x2f, 0x00);

  const out = new Uint8Array(14 + 8 + trackBytes.length);
  // MThd: Format 0, 1 track, 480 TPQ
  out.set([0x4d, 0x54, 0x68, 0x64, 0x00, 0x00, 0x00, 0x06, 0x00, 0x00, 0x00, 0x01], 0);
  out[12] = (ticksPerQuarter >> 8) & 0xff;
  out[13] = ticksPerQuarter & 0xff;
  // MTrk
  out.set([0x4d, 0x54, 0x72, 0x6b], 14);
  const len = trackBytes.length;
  out[18] = (len >>> 24) & 0xff;
  out[19] = (len >>> 16) & 0xff;
  out[20] = (len >>> 8) & 0xff;
  out[21] = len & 0xff;
  out.set(trackBytes, 22);
  return out;
}

/**
 * Validates JSON MIDI data (string or object), compiles it into binary Standard MIDI (.mid)
 * bytes, and parses the compiled binary back into playable CustomMidiBgm.
 */
export function compileCloudMidiJsonToMidiExecution(
  rawJsonOrObj: unknown,
  fallbackFilename?: string
): { compiledMidiBytes: Uint8Array; bgm: CustomMidiBgm } | null {
  try {
    const parsedInput =
      typeof rawJsonOrObj === 'string' ? JSON.parse(rawJsonOrObj) : rawJsonOrObj;
    const sanitized = sanitizeCustomMidiBgm(parsedInput);
    if (!sanitized) return null;
    const compiledMidiBytes = compileCustomMidiBgmToStandardMidiBytes(sanitized);
    const filename =
      fallbackFilename && fallbackFilename.trim()
        ? fallbackFilename.trim()
        : `${sanitized.name}.mid`;
    const bgm = parseMidiFileToCustomBgm(compiledMidiBytes, filename);
    return { compiledMidiBytes, bgm };
  } catch {
    return null;
  }
}

