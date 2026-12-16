/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Web Audio API Polyphonic Synthesizer for Authentic SNES S-SMP/S-DSP & Multi-Timbral MIDI Music
import { CustomMidiBgm, MidiBgmNote, midiNoteToFreq } from './midiBgm.ts';
import {
  getRepositoryDefaultMidiBgm,
  getRepositoryDefaultMidiJingle,
  listLoadedRepositoryMidiJingles,
  listLoadedRepositoryMidiTracks,
  REPO_MIDI_JINGLES,
  REPO_MIDI_TRACKS,
  RepoMidiJingleId,
  RepoMusicTrack,
} from './midiRepo.ts';
import {
  buildSnesDspBus,
  buildSnesSfxMasterBus,
  classifySnesInstrument,
  createSnesSoftClipCurve,
  getSnesInstrumentCatalogEntry,
  getSnesInstrumentSpec,
  SNES_INSTRUMENT_CATALOG,
  SnesDspBusNodes,
  SnesEchoMode,
  SnesInstrumentCatalogEntry,
  SnesInstrumentPreset,
  SnesSfxMasterBusNodes,
  SnesSynthProfile,
  SnesWavetableBank,
  SnesWavetableId,
} from './snesDsp.ts';

import {
  ALL_DIGITAL_AUDIO_FORMATS,
  ALL_REPO_TESTABLE_AUDIO_FORMATS,
  DecodedDigitalSample,
  DigitalAudioBufferBank,
  DigitalAudioFormatExt,
  DigitalAudioUltraHdMode,
  DigitalOrArchiveFormatExt,
  DigitalSampleFamily,
  EXTRA_AUDIO_ARCHIVE_FORMATS,
  GEW_DIGITAL_FORMATS,
  loadDigitalAudioPayload,
  mapPresetToDigitalFamily,
  MIDI_AUDIO_FORMATS,
  ParsedDigitalAssetResult,
  SMT_DIGITAL_FORMATS,
} from './digitalAudioData.ts';
import {
  DIGITAL_AUDIO_LEVEL_DIRS,
  getRepositoryDigitalAssetsForStem,
  listLoadedRepositoryDigitalAssets,
  RepoDigitalAssetEntry,
} from './digitalAudioRepo.ts';

export {
  ALL_DIGITAL_AUDIO_FORMATS,
  ALL_REPO_TESTABLE_AUDIO_FORMATS,
  classifySnesInstrument,
  DIGITAL_AUDIO_LEVEL_DIRS,
  EXTRA_AUDIO_ARCHIVE_FORMATS,
  GEW_DIGITAL_FORMATS,
  getSnesInstrumentCatalogEntry,
  getSnesInstrumentSpec,
  loadDigitalAudioPayload,
  MIDI_AUDIO_FORMATS,
  SMT_DIGITAL_FORMATS,
  SNES_INSTRUMENT_CATALOG,
};
export type {
  DigitalAudioFormatExt,
  DigitalAudioUltraHdMode,
  DigitalOrArchiveFormatExt,
  ParsedDigitalAssetResult,
  RepoDigitalAssetEntry,
  SnesEchoMode,
  SnesInstrumentCatalogEntry,
  SnesInstrumentPreset,
  SnesSynthProfile,
};

export type GmInstrumentPatch =
  | 'piano'
  | 'bell_fm'
  | 'organ'
  | 'pluck'
  | 'bass'
  | 'strings_pad'
  | 'brass_reed'
  | 'flute_pipe'
  | 'synth_lead'
  | 'drums';

export function classifyGmInstrumentPatch(
  program: number | undefined,
  role: 0 | 1 | 2 | 3
): GmInstrumentPatch {
  if (role === 3) return 'drums';
  if (typeof program === 'number' && Number.isFinite(program) && program >= 0) {
    const p = Math.max(0, Math.min(127, Math.round(program)));
    if (p <= 7) return 'piano';
    if (p <= 15) return 'bell_fm';
    if (p <= 23) return 'organ';
    if (p <= 31) return 'pluck';
    if (p <= 39) return 'bass';
    if (p <= 55) return 'strings_pad';
    if (p <= 71) return 'brass_reed';
    if (p <= 79) return 'flute_pipe';
    if (p <= 95) return 'synth_lead';
    if (p <= 103) return 'strings_pad';
    return 'bell_fm';
  }
  if (role === 1) return 'bass';
  if (role === 2) return 'strings_pad';
  return 'synth_lead';
}

type Note = [freq: number, duration: number];

export interface CreditsPlaybackState {
  track: string;
  isMidi: boolean;
  durationSec: number | null;
  elapsedSec: number | null;
  isActivelyPlaying: boolean;
  isPaused: boolean;
}

// Standard Note Frequencies (Hz)
const N = {
  REST: 0,
  E2: 82.41, F2: 87.31, G2: 98.00, A2: 110.00, As2: 116.54, B2: 123.47,
  C3: 130.81, D3: 146.83, Ds3: 155.56, E3: 164.81, F3: 174.61, Fs3: 185.00, G3: 196.00, Gs3: 207.65, A3: 220.00, As3: 233.08, B3: 246.94,
  C4: 261.63, Cs4: 277.18, D4: 293.66, Ds4: 311.13, E4: 329.63, F4: 349.23, Fs4: 369.99, G4: 392.00, Gs4: 415.30, A4: 440.00, As4: 466.16, B4: 493.88,
  C5: 523.25, Cs5: 554.37, D5: 587.33, Ds5: 622.25, E5: 659.25, F5: 698.46, Fs5: 739.99, G5: 783.99, Gs5: 830.61, A5: 880.00, As5: 932.33, B5: 987.77,
  C6: 1046.50, D6: 1174.66, Ds6: 1244.51, E6: 1318.51, F6: 1396.91, Fs6: 1479.98, G6: 1567.98, Gs6: 1661.22, A6: 1760.00, As6: 1864.66, B6: 1975.53,
};

export class SoundEngine {
  private static instance: SoundEngine;
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicBusGain: GainNode | null = null;
  private musicWarmFilter: BiquadFilterNode | null = null;
  private musicPresenceFilter: BiquadFilterNode | null = null;
  private musicCompressor: DynamicsCompressorNode | null = null;
  private reverbSendGain: GainNode | null = null;
  private reverbConvolver: ConvolverNode | null = null;
  private reverbReturnGain: GainNode | null = null;
  private snesDspBus: SnesDspBusNodes | null = null;
  private sfxMasterBus: SnesSfxMasterBusNodes | null = null;
  private snesWavetableBank: SnesWavetableBank | null = null;
  private snesOverdriveCurve: Float32Array<ArrayBuffer> | null = null;
  private snesEchoMode: SnesEchoMode = 'classic';
  private snesSynthProfile: SnesSynthProfile = 'workstation_128bit';
  private ultraSynthEnabled: boolean = true;
  private extensionSnesDspAllowed: boolean = true;
  private noiseBuffer: AudioBuffer | null = null;

  private isMuted: boolean = false;
  private volume: number = 0.6;
  private musicEnabled: boolean = true;
  private currentTrack: 'overworld' | 'underground' | 'underwater' | 'castle' | 'ghost_house' | 'desert' | 'snow' | 'sky' | 'forest' | 'volcano' | 'night' | 'sunset' | 'star_world' | 'bonus' | 'starman' | 'credits' | 'custom_midi' | 'none' = 'none';

  // Music sequence playback state
  private musicTimer: number | null = null;
  private musicStep: number = 0;
  private musicPaused: boolean = false;
  private commercialSuspended: boolean = false;
  private currentScore: Note[] = [];
  private currentBass: Note[] = [];

  // Custom / Repository MIDI BGM playback state
  private activeCustomMidi: CustomMidiBgm | null = null;
  private activeMidiSource: 'none' | 'custom_midi' | 'repo_midi' = 'none';
  private customMidiTimer: number | null = null;
  private customMidiStartTime: number = 0;
  private customMidiLoopNum: number = 0;
  private customMidiNextIdx: number = 0;
  private activeMusicVoices: Set<{ stop: (atTime: number) => void; expiresAt: number; role: 0 | 1 | 2 | 3 }> = new Set();
  private static readonly MAX_ACTIVE_MUSIC_VOICES = 512;
  private soundTestBypassMusicDisable: boolean = false;
  private isStartingTrack: boolean = false;
  private isResumingPendingMusic: boolean = false;
  private lastPlayedMidiJingle: RepoMidiJingleId | null = null;
  private digitalAudioMode: DigitalAudioUltraHdMode = 'hybrid';
  private lastActiveDigitalMode: 'hybrid' | 'digital_only' = 'hybrid';
  private digitalBufferBank: DigitalAudioBufferBank | null = null;
  private pendingRepoTrackSamples: DecodedDigitalSample[] = [];
  private pendingCustomDigitalSamples: DecodedDigitalSample[] = [];
  private loadedDigitalAssetSummary: ParsedDigitalAssetResult | null = null;
  private activeRepoDigitalAssets: RepoDigitalAssetEntry[] = [];
  private hdActivatedByRepoFile: boolean = false;

  private constructor() {
    try {
      if (typeof localStorage !== 'undefined') {
        const savedProfile = localStorage.getItem('smb_snes_synth_profile');
        if (
          savedProfile === 'workstation_128bit' ||
          savedProfile === 'workstation_64bit' ||
          savedProfile === 'workstation_32bit' ||
          savedProfile === 'studio_hd' ||
          savedProfile === 'snes_classic' ||
          savedProfile === 'arcade_fm' ||
          savedProfile === 'symphonic_ultra'
        ) {
          this.snesSynthProfile = savedProfile;
        }
        const savedDigitalMode = localStorage.getItem('smb_digital_audio_mode');
        if (
          savedDigitalMode === 'hybrid' ||
          savedDigitalMode === 'digital_only' ||
          savedDigitalMode === 'midi_only'
        ) {
          this.digitalAudioMode = savedDigitalMode;
          if (savedDigitalMode !== 'midi_only') {
            this.lastActiveDigitalMode = savedDigitalMode;
          }
        }
      }
    } catch {
      // Ignore storage access errors in headless tests
    }
  }

  public static get(): SoundEngine {
    if (!SoundEngine.instance) {
      SoundEngine.instance = new SoundEngine();
    }
    return SoundEngine.instance;
  }

  private createRoomImpulseBuffer(ctx: AudioContext): AudioBuffer {
    const durationSec = 1.85;
    const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    const preDelay = Math.min(length - 1, Math.floor(ctx.sampleRate * 0.016));
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const work64 = new Float64Array(length);
      let lpState = 0;
      const tapOffsets =
        ch === 0
          ? [0.014, 0.023, 0.037, 0.053, 0.071, 0.097]
          : [0.018, 0.029, 0.043, 0.061, 0.083, 0.109];
      tapOffsets.forEach((tapSec, idx) => {
        const pos = Math.min(length - 1, Math.floor(ctx.sampleRate * tapSec));
        const sign = (idx + ch) % 2 === 0 ? 1 : -1;
        work64[pos] += sign * (0.24 * Math.pow(0.84, idx));
      });
      for (let i = preDelay; i < length; i++) {
        const progress = (i - preDelay) / Math.max(1, length - preDelay);
        const fast = Math.pow(1 - progress, 4.6);
        const slow = Math.pow(1 - progress, 2.05);
        const env = 0.56 * fast + 0.44 * slow;
        const white = (Math.random() * 2 - 1) * env * 0.4;
        lpState = lpState * 0.4 + white * 0.6;
        work64[i] += lpState;
      }
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        data[i] = work64[i];
      }
    }
    return impulse;
  }

  private getOrCreateNoiseBuffer(): AudioBuffer | null {
    if (!this.ctx) return null;
    if (this.noiseBuffer) return this.noiseBuffer;
    const length = Math.max(1, Math.floor(this.ctx.sampleRate * 0.6));
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private init() {
    if (this.ctx) return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(
        this.isMuted || this.commercialSuspended ? 0 : this.volume,
        this.ctx.currentTime
      );
      this.masterGain.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.setValueAtTime(0.86, this.ctx.currentTime);
      try {
        this.sfxMasterBus = buildSnesSfxMasterBus(this.ctx, this.masterGain);
        if (this.sfxMasterBus) {
          this.sfxMasterBus.setStereoDepth(this.isEffectiveUltraSynth());
          this.sfxGain.connect(this.sfxMasterBus.sfxInput);
        } else {
          this.sfxGain.connect(this.masterGain);
        }
      } catch {
        this.sfxGain.connect(this.masterGain);
      }

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.setValueAtTime(0.5, this.ctx.currentTime);
      this.musicGain.connect(this.masterGain);

      // 128-Bit Quad-Precision Full HD + SNES S-DSP mastering chain: 512-harmonic Two-Sum wavetables + 8192pt 4x saturator + FIR echo + 8-tap ER + stereo convolution hall
      try {
        this.digitalBufferBank = new DigitalAudioBufferBank(this.ctx);
        if (this.pendingRepoTrackSamples.length > 0) {
          this.digitalBufferBank.setRepoTrackSamples(this.pendingRepoTrackSamples);
        }
        if (this.pendingCustomDigitalSamples.length > 0) {
          this.digitalBufferBank.setCustomSamples(this.pendingCustomDigitalSamples);
        }
        this.snesWavetableBank = new SnesWavetableBank(this.ctx, 512);
        this.snesOverdriveCurve = createSnesSoftClipCurve(8192, 3.2);
        this.snesDspBus = buildSnesDspBus(
          this.ctx,
          this.musicGain,
          this.snesEchoMode,
          this.snesSynthProfile
        );
        if (this.snesDspBus) {
          this.snesDspBus.setUltraChorusEnabled(this.isEffectiveUltraSynth());
          this.musicBusGain = this.snesDspBus.dryInput;
        } else {
          this.musicBusGain = this.ctx.createGain();
          this.musicBusGain.gain.setValueAtTime(1.0, this.ctx.currentTime);

          let chainTail: AudioNode = this.musicBusGain;
          if (typeof this.ctx.createBiquadFilter === 'function') {
            this.musicWarmFilter = this.ctx.createBiquadFilter();
            this.musicWarmFilter.type = 'lowshelf';
            this.musicWarmFilter.frequency.setValueAtTime(140, this.ctx.currentTime);
            this.musicWarmFilter.gain.setValueAtTime(2.6, this.ctx.currentTime);
            chainTail.connect(this.musicWarmFilter);
            chainTail = this.musicWarmFilter;

            this.musicPresenceFilter = this.ctx.createBiquadFilter();
            this.musicPresenceFilter.type = 'lowpass';
            this.musicPresenceFilter.frequency.setValueAtTime(10200, this.ctx.currentTime);
            this.musicPresenceFilter.Q.setValueAtTime(0.6, this.ctx.currentTime);
            chainTail.connect(this.musicPresenceFilter);
            chainTail = this.musicPresenceFilter;
          }

          if (typeof this.ctx.createDynamicsCompressor === 'function') {
            this.musicCompressor = this.ctx.createDynamicsCompressor();
            this.musicCompressor.threshold.setValueAtTime(-16, this.ctx.currentTime);
            this.musicCompressor.knee.setValueAtTime(12, this.ctx.currentTime);
            this.musicCompressor.ratio.setValueAtTime(4, this.ctx.currentTime);
            this.musicCompressor.attack.setValueAtTime(0.008, this.ctx.currentTime);
            this.musicCompressor.release.setValueAtTime(0.16, this.ctx.currentTime);
            chainTail.connect(this.musicCompressor);
            chainTail = this.musicCompressor;
          }

          chainTail.connect(this.musicGain);
        }

        if (typeof this.ctx.createConvolver === 'function') {
          this.reverbSendGain = this.ctx.createGain();
          this.reverbSendGain.gain.setValueAtTime(0.17, this.ctx.currentTime);
          this.reverbConvolver = this.ctx.createConvolver();
          this.reverbConvolver.buffer = this.createRoomImpulseBuffer(this.ctx);
          this.reverbReturnGain = this.ctx.createGain();
          this.reverbReturnGain.gain.setValueAtTime(0.25, this.ctx.currentTime);
          this.musicBusGain.connect(this.reverbSendGain);
          this.reverbSendGain.connect(this.reverbConvolver);
          this.reverbConvolver.connect(this.reverbReturnGain);
          this.reverbReturnGain.connect(this.musicGain);
        }
      } catch {
        this.musicBusGain = this.musicGain;
      }
    } catch {
      // AudioContext not supported or blocked
    }
  }

  private maybeResumePendingMusic() {
    if (this.isStartingTrack || this.isResumingPendingMusic) return;
    if (
      !this.commercialSuspended &&
      !this.musicPaused &&
      (this.musicEnabled || this.soundTestBypassMusicDisable) &&
      this.currentTrack !== 'none' &&
      this.musicTimer === null &&
      this.customMidiTimer === null &&
      this.ctx?.state === 'running'
    ) {
      this.isResumingPendingMusic = true;
      try {
        if (this.activeCustomMidi && this.activeCustomMidi.notes.length > 0) {
          this.startCustomMidiScheduler();
        } else if (this.currentScore.length > 0) {
          this.playNextMusicSlice();
        } else if (this.currentTrack !== 'custom_midi') {
          this.playMusic(this.currentTrack);
        }
      } finally {
        this.isResumingPendingMusic = false;
      }
    }
  }

  public resume(options?: { skipAutoResumeMusic?: boolean }) {
    if (this.commercialSuspended) return;
    if (
      !this.ctx &&
      typeof navigator !== 'undefined' &&
      'userActivation' in navigator
    ) {
      const userAct = (navigator as { userActivation?: { hasBeenActive?: boolean } }).userActivation;
      if (userAct && !userAct.hasBeenActive) {
        return;
      }
    }
    this.init();
    if (!this.ctx) return;
    const shouldAutoResumeMusic = !options?.skipAutoResumeMusic;
    if (this.ctx.state === 'suspended') {
      this.ctx
        .resume()
        .then(() => {
          if (shouldAutoResumeMusic) {
            this.maybeResumePendingMusic();
          }
        })
        .catch(() => {});
    } else if (this.ctx.state === 'running' && shouldAutoResumeMusic) {
      this.maybeResumePendingMusic();
    }
  }

  public setVolume(val: number) {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(
        this.isMuted || this.commercialSuspended ? 0 : this.volume,
        this.ctx.currentTime
      );
    }
  }

  public toggleMute(): boolean {
    this.isMuted = !this.isMuted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(
        this.isMuted || this.commercialSuspended ? 0 : this.volume,
        this.ctx.currentTime
      );
    }
    return this.isMuted;
  }

  public isCommercialSuspended(): boolean {
    return this.commercialSuspended;
  }

  public setCommercialSuspended(suspended: boolean) {
    this.commercialSuspended = suspended;
    if (suspended) {
      this.stopMusicSequence();
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setValueAtTime(0, this.ctx.currentTime);
      }
      if (this.ctx && this.ctx.state === 'running' && typeof this.ctx.suspend === 'function') {
        this.ctx.suspend().catch(() => {});
      }
      return;
    }

    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(this.isMuted ? 0 : this.volume, this.ctx.currentTime);
    }

    const startActiveTrack = () => {
      if (
        this.commercialSuspended ||
        this.musicPaused ||
        !(this.musicEnabled || this.soundTestBypassMusicDisable) ||
        this.currentTrack === 'none'
      ) {
        return;
      }
      if (this.activeCustomMidi && this.activeCustomMidi.notes.length > 0) {
        this.stopMusicSequence();
        this.startCustomMidiScheduler();
      } else if (this.currentScore.length > 0) {
        this.stopMusicSequence();
        this.playNextMusicSlice();
      } else if (this.currentTrack !== 'custom_midi') {
        this.playMusic(this.currentTrack);
      }
    };

    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx
        .resume()
        .then(() => {
          if (this.masterGain && this.ctx && !this.commercialSuspended) {
            this.masterGain.gain.setValueAtTime(this.isMuted ? 0 : this.volume, this.ctx.currentTime);
          }
          startActiveTrack();
        })
        .catch(() => {});
    } else {
      startActiveTrack();
    }
  }

  public toggleMusic(): boolean {
    this.soundTestBypassMusicDisable = false;
    this.musicEnabled = !this.musicEnabled;
    if (!this.musicEnabled) {
      this.stopMusic();
    } else if (!this.commercialSuspended) {
      if (this.currentTrack === 'custom_midi' && this.activeCustomMidi) {
        this.playCustomMidi(this.activeCustomMidi);
      } else if (this.currentTrack !== 'none' && this.currentTrack !== 'custom_midi') {
        this.playMusic(this.currentTrack);
      }
    }
    return this.musicEnabled;
  }

  public setSnesEchoMode(mode: SnesEchoMode) {
    this.snesEchoMode = mode;
    if (this.snesDspBus) {
      this.snesDspBus.setEchoMode(mode);
    }
  }

  public getSnesEchoMode(): SnesEchoMode {
    return this.snesEchoMode;
  }

  public setSnesSynthProfile(profile: SnesSynthProfile) {
    this.snesSynthProfile = profile;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('smb_snes_synth_profile', profile);
      }
    } catch {
      // Ignore storage access errors
    }
    if (this.snesDspBus) {
      this.snesDspBus.setSynthProfile(profile);
    }
  }

  public getSnesSynthProfile(): SnesSynthProfile {
    return this.snesSynthProfile;
  }

  public isEffectiveUltraSynth(): boolean {
    return (
      (this.ultraSynthEnabled || this.hdActivatedByRepoFile) &&
      this.extensionSnesDspAllowed
    );
  }

  private syncDspHdState() {
    const active = this.isEffectiveUltraSynth();
    if (this.snesDspBus) {
      this.snesDspBus.setUltraChorusEnabled(active);
      this.snesDspBus.setSynthProfile(
        this.hdActivatedByRepoFile && this.snesSynthProfile === 'snes_classic'
          ? 'workstation_128bit'
          : this.snesSynthProfile
      );
    }
    if (this.sfxMasterBus) {
      this.sfxMasterBus.setStereoDepth(active);
    }
  }

  private resolveTrackDigitalHdState(stem: string): CustomMidiBgm | null {
    const matches = getRepositoryDigitalAssetsForStem(stem);
    const allowed = this.digitalAudioMode !== 'midi_only' && this.extensionSnesDspAllowed;
    if (!allowed || matches.length === 0) {
      this.activeRepoDigitalAssets = [];
      this.hdActivatedByRepoFile = false;
      this.pendingRepoTrackSamples = [];
      this.digitalBufferBank?.clearRepoTrackSamples();
      this.syncDspHdState();
      return null;
    }

    this.activeRepoDigitalAssets = matches;
    this.hdActivatedByRepoFile = true;
    const combinedSamples = matches.flatMap((entry) => entry.parsed.samples);
    this.pendingRepoTrackSamples = combinedSamples;
    this.digitalBufferBank?.setRepoTrackSamples(combinedSamples);
    this.syncDspHdState();

    const seqAsset = matches.find(
      (entry) => entry.parsed.sequenceMidi && entry.parsed.sequenceMidi.notes.length > 0
    );
    return seqAsset?.parsed.sequenceMidi ?? null;
  }

  public setExtensionSnesDspAllowed(allowed: boolean) {
    this.extensionSnesDspAllowed = Boolean(allowed);
    if (!this.extensionSnesDspAllowed) {
      this.activeRepoDigitalAssets = [];
      this.hdActivatedByRepoFile = false;
      this.pendingRepoTrackSamples = [];
      this.digitalBufferBank?.clearRepoTrackSamples();
    }
    this.syncDspHdState();
  }

  public isExtensionSnesDspAllowed(): boolean {
    return this.extensionSnesDspAllowed;
  }

  public setUltraSynthEnabled(enabled: boolean) {
    this.ultraSynthEnabled = Boolean(enabled);
    this.syncDspHdState();
  }

  public isUltraSynthEnabled(): boolean {
    return this.isEffectiveUltraSynth();
  }

  public setDigitalAudioMode(mode: DigitalAudioUltraHdMode) {
    this.digitalAudioMode = mode;
    if (mode !== 'midi_only') {
      this.lastActiveDigitalMode = mode;
    }
    if (mode === 'midi_only') {
      this.activeRepoDigitalAssets = [];
      this.hdActivatedByRepoFile = false;
      this.pendingRepoTrackSamples = [];
      this.digitalBufferBank?.clearRepoTrackSamples();
      this.syncDspHdState();
    } else if (this.currentTrack !== 'none' && this.currentTrack !== 'custom_midi') {
      this.resolveTrackDigitalHdState(this.currentTrack);
    }
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('smb_digital_audio_mode', mode);
      }
    } catch {
      // Ignore storage errors
    }
  }

  public getDigitalAudioMode(): DigitalAudioUltraHdMode {
    return this.digitalAudioMode;
  }

  public isDigitalAudioUltraHdEnabled(): boolean {
    return this.digitalAudioMode !== 'midi_only' && this.extensionSnesDspAllowed;
  }

  public setDigitalAudioUltraHdEnabled(enabled: boolean) {
    if (enabled) {
      this.setDigitalAudioMode(this.lastActiveDigitalMode || 'hybrid');
    } else {
      this.setDigitalAudioMode('midi_only');
    }
  }

  public isDigitalCombinedWithMidi(): boolean {
    return this.digitalAudioMode === 'hybrid';
  }

  public setDigitalCombineWithMidi(combine: boolean) {
    this.setDigitalAudioMode(combine ? 'hybrid' : 'digital_only');
  }

  public importDigitalAudioFile(bytes: Uint8Array, fileName: string): ParsedDigitalAssetResult {
    const parsed = loadDigitalAudioPayload(bytes, fileName);
    this.loadedDigitalAssetSummary = parsed;
    this.pendingCustomDigitalSamples = parsed.samples;
    if (this.digitalBufferBank) {
      this.digitalBufferBank.setCustomSamples(parsed.samples);
    }
    if (this.digitalAudioMode === 'midi_only') {
      this.setDigitalAudioMode('hybrid');
    }
    if (parsed.sequenceMidi && parsed.sequenceMidi.notes.length > 0 && !this.commercialSuspended) {
      this.playCustomMidi(parsed.sequenceMidi, { bypassMusicDisabled: true });
    }
    return parsed;
  }

  public clearImportedDigitalAudio() {
    this.loadedDigitalAssetSummary = null;
    this.pendingCustomDigitalSamples = [];
    this.digitalBufferBank?.clearCustomSamples();
  }

  public previewImportedDigitalSample(index = 0): boolean {
    if (this.commercialSuspended || this.isMuted) return false;
    this.init();
    if (!this.ctx || !this.digitalBufferBank || typeof this.ctx.createBufferSource !== 'function') {
      return false;
    }
    const sample =
      this.pendingCustomDigitalSamples[index] ||
      this.digitalBufferBank.findBestSample('piano', { allowSmt: true, allowGew: true });
    if (!sample) return false;
    const buf = this.digitalBufferBank.getAudioBuffer(sample);
    if (!buf) return false;
    const play = () => {
      if (!this.ctx || this.commercialSuspended || this.isMuted) return;
      const now = this.ctx.currentTime + 0.01;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.42, now);
      src.connect(g);
      const disconnect = this.connectMusicOut(g, 0, 0.2, 0.15);
      src.onended = () => disconnect();
      src.start(now);
      src.stop(now + Math.min(2.4, Math.max(0.25, buf.duration)));
    };
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().then(play).catch(() => {});
    } else {
      play();
    }
    return true;
  }

  public getStatus() {
    return {
      muted: this.isMuted,
      volume: this.volume,
      musicEnabled: this.musicEnabled,
      currentTrack: this.currentTrack,
      commercialSuspended: this.commercialSuspended,
      activeMidiSource: this.activeMidiSource,
      activeMidiName: this.activeCustomMidi?.name ?? null,
      snesEchoMode: this.snesEchoMode,
      snesSynthProfile: this.snesSynthProfile,
      snesInstrumentCount: SNES_INSTRUMENT_CATALOG.length,
      snesMaxPolyphony: SoundEngine.MAX_ACTIVE_MUSIC_VOICES,
      snesBitDepth: 128 as const,
      snesHarmonicResolution: this.snesWavetableBank?.getHarmonicCount() ?? 512,
      snesSfxMastered: Boolean(this.sfxMasterBus),
      ultraSynthEnabled: this.isEffectiveUltraSynth(),
      snesDspExtensionActive: this.extensionSnesDspAllowed,
      lastPlayedMidiJingle: this.lastPlayedMidiJingle,
      digitalAudioMode: this.digitalAudioMode,
      digitalAudioUltraHdEnabled: this.isDigitalAudioUltraHdEnabled(),
      digitalCombineWithMidi: this.isDigitalCombinedWithMidi(),
      digitalSmtFormats: [...SMT_DIGITAL_FORMATS],
      digitalGewFormats: [...GEW_DIGITAL_FORMATS],
      digitalRepoDirs: { ...DIGITAL_AUDIO_LEVEL_DIRS },
      hdActivatedByRepoFile: this.hdActivatedByRepoFile,
      activeRepoDigitalAssets: this.activeRepoDigitalAssets.map((entry) => ({
        fileName: entry.fileName,
        ext: entry.ext,
        folder: entry.folder,
        ecosystem: entry.ecosystem,
        sampleCount: entry.parsed.samples.length,
      })),
      audioContextState: this.ctx ? this.ctx.state : ('uninitialized' as const),
      loadedMidiTracksCount: listLoadedRepositoryMidiTracks().length,
      loadedMidiJinglesCount: listLoadedRepositoryMidiJingles().length,
      loadedRepoDigitalCount: listLoadedRepositoryDigitalAssets().length,
      loadedRepoSpcCount: listLoadedRepositoryDigitalAssets().filter((a) => a.ext === '.spc').length,
      digitalSampleCount: this.digitalBufferBank?.getSampleCount() ?? 0,
      loadedDigitalAsset: this.loadedDigitalAssetSummary
        ? {
            fileName: this.loadedDigitalAssetSummary.fileName,
            format: this.loadedDigitalAssetSummary.format,
            ecosystem: this.loadedDigitalAssetSummary.ecosystem,
            summary: this.loadedDigitalAssetSummary.summary,
            sampleCount: this.loadedDigitalAssetSummary.samples.length,
          }
        : null,
    };
  }

  public getCreditsPlaybackState(): CreditsPlaybackState {
    const repoCredits = getRepositoryDefaultMidiBgm('credits');
    const isMidi =
      this.currentTrack === 'credits' &&
      this.activeCustomMidi !== null &&
      this.activeCustomMidi.notes.length > 0;
    const durationSec = isMidi
      ? this.activeCustomMidi!.durationSec
      : repoCredits?.durationSec ?? null;
    const isPaused = this.musicPaused || this.commercialSuspended;
    const isActivelyPlaying =
      isMidi &&
      !isPaused &&
      this.musicEnabled &&
      this.customMidiTimer !== null &&
      this.ctx?.state === 'running' &&
      this.customMidiStartTime > 0;
    const elapsedSec =
      isActivelyPlaying && this.ctx
        ? Math.max(0, this.ctx.currentTime - this.customMidiStartTime)
        : null;

    return {
      track: this.currentTrack,
      isMidi,
      durationSec,
      elapsedSec,
      isActivelyPlaying,
      isPaused,
    };
  }

  // --- 64-BIT GAME MEDIA & SOUND EFFECTS HELPERS ---

  private playOneShotRepoMidiJingle(jingleId: RepoMidiJingleId): boolean {
    const seqOverride = this.resolveTrackDigitalHdState(jingleId);
    const repoJingle =
      (this.digitalAudioMode === 'digital_only' && seqOverride ? seqOverride : null) ||
      getRepositoryDefaultMidiJingle(jingleId) ||
      seqOverride;
    if (!repoJingle || repoJingle.notes.length === 0) return false;
    if (this.commercialSuspended) return true;
    this.init();
    if (!this.ctx || !this.getMusicTargetNode()) return false;
    this.lastPlayedMidiJingle = jingleId;
    const scheduleAll = () => {
      if (this.commercialSuspended || this.isMuted || !this.ctx || !this.getMusicTargetNode()) return;
      const baseAt = this.ctx.currentTime + 0.01;
      for (const note of repoJingle.notes) {
        const when = baseAt + Math.max(0, note.t);
        if (note.r === 3) {
          this.triggerMidiDrumHit(when, note);
        } else {
          this.triggerMidiMelodicVoice(when, note);
        }
      }
    };
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().then(scheduleAll).catch(() => {});
    } else {
      scheduleAll();
    }
    return true;
  }

  private apply64BitSfxWave(osc: OscillatorNode, waveId: SnesWavetableId, fallback: OscillatorType) {
    const wave = this.isEffectiveUltraSynth() ? this.snesWavetableBank?.getWave(waveId) : null;
    if (wave && typeof osc.setPeriodicWave === 'function') {
      osc.setPeriodicWave(wave);
    } else {
      osc.type = fallback;
    }
  }

  private scheduleHarmonicSfxTone(
    freq: number,
    startAt: number,
    dur: number,
    amp: number,
    waveId: SnesWavetableId = 'pulse25',
    fallback: OscillatorType = 'square'
  ) {
    if (!this.ctx || !this.sfxGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    this.apply64BitSfxWave(osc, waveId, fallback);
    osc.frequency.setValueAtTime(freq, startAt);
    gain.gain.setValueAtTime(0.001, startAt);
    gain.gain.linearRampToValueAtTime(amp, startAt + Math.min(0.005, dur * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.001, startAt + dur);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(startAt);
    osc.stop(startAt + dur + 0.005);

    if (this.ultraSynthEnabled && dur >= 0.04) {
      const shimmerOsc = this.ctx.createOscillator();
      const shimmerGain = this.ctx.createGain();
      this.apply64BitSfxWave(shimmerOsc, 'snesFlute', 'triangle');
      shimmerOsc.frequency.setValueAtTime(freq * 2, startAt);
      if (shimmerOsc.detune) shimmerOsc.detune.setValueAtTime(6, startAt);
      shimmerGain.gain.setValueAtTime(0.001, startAt);
      shimmerGain.gain.linearRampToValueAtTime(amp * 0.22, startAt + Math.min(0.006, dur * 0.2));
      shimmerGain.gain.exponentialRampToValueAtTime(0.001, startAt + dur * 0.92);
      shimmerOsc.connect(shimmerGain);
      shimmerGain.connect(this.sfxGain);
      shimmerOsc.start(startAt);
      shimmerOsc.stop(startAt + dur + 0.005);
    }
  }

  public playJumpSmall() {
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    this.apply64BitSfxWave(osc, 'pulse25', 'square');
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(560, now + 0.14);

    gain.gain.setValueAtTime(0.28, now);
    gain.gain.linearRampToValueAtTime(0.01, now + 0.16);

    osc.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(now);
    osc.stop(now + 0.16);

    if (this.ultraSynthEnabled) {
      const subOsc = this.ctx.createOscillator();
      const subGain = this.ctx.createGain();
      subOsc.type = 'triangle';
      subOsc.frequency.setValueAtTime(70, now);
      subOsc.frequency.exponentialRampToValueAtTime(280, now + 0.14);
      subGain.gain.setValueAtTime(0.11, now);
      subGain.gain.linearRampToValueAtTime(0.005, now + 0.15);
      subOsc.connect(subGain);
      subGain.connect(this.sfxGain);
      subOsc.start(now);
      subOsc.stop(now + 0.15);
    }
  }

  public playJumpSuper() {
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(120, now);
    osc.frequency.exponentialRampToValueAtTime(700, now + 0.2);

    gain.gain.setValueAtTime(0.35, now);
    gain.gain.linearRampToValueAtTime(0.01, now + 0.22);

    osc.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(now);
    osc.stop(now + 0.22);
  }

  public playSpinJump() {
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.055);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.11);
    osc.frequency.exponentialRampToValueAtTime(840, now + 0.18);

    gain.gain.setValueAtTime(0.32, now);
    gain.gain.linearRampToValueAtTime(0.01, now + 0.2);

    osc.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playSpinBounce() {
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.07);
    osc.frequency.exponentialRampToValueAtTime(660, now + 0.12);

    gain.gain.setValueAtTime(0.24, now);
    gain.gain.linearRampToValueAtTime(0.01, now + 0.13);

    osc.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playSwim() {
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.11);

    gain.gain.setValueAtTime(0.24, now);
    gain.gain.linearRampToValueAtTime(0.01, now + 0.12);

    osc.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playCoin() {
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    this.apply64BitSfxWave(osc, 'pulse25', 'square');
    osc.frequency.setValueAtTime(N.B5, now);
    osc.frequency.setValueAtTime(N.E6, now + 0.08);

    gain.gain.setValueAtTime(0.28, now);
    gain.gain.setValueAtTime(0.28, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

    osc.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(now);
    osc.stop(now + 0.35);

    if (this.ultraSynthEnabled) {
      const bell = this.ctx.createOscillator();
      const bellGain = this.ctx.createGain();
      this.apply64BitSfxWave(bell, 'snesBrightPiano', 'triangle');
      bell.frequency.setValueAtTime(N.B5 * 2, now);
      bell.frequency.setValueAtTime(N.E6 * 2, now + 0.08);
      bellGain.gain.setValueAtTime(0.08, now);
      bellGain.gain.setValueAtTime(0.09, now + 0.08);
      bellGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      bell.connect(bellGain);
      bellGain.connect(this.sfxGain);
      bell.start(now);
      bell.stop(now + 0.34);
    }
  }

  public playStomp() {
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(60, now + 0.12);

    gain.gain.setValueAtTime(0.4, now);
    gain.gain.linearRampToValueAtTime(0.01, now + 0.12);

    osc.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playKick() {
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(70, now + 0.15);

    gain.gain.setValueAtTime(0.4, now);
    gain.gain.linearRampToValueAtTime(0.01, now + 0.15);

    osc.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playBump() {
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(120, now);
    osc.frequency.linearRampToValueAtTime(50, now + 0.1);

    gain.gain.setValueAtTime(0.4, now);
    gain.gain.linearRampToValueAtTime(0.01, now + 0.1);

    osc.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playBrickBreak() {
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    // Noise buffer burst
    const bufferSize = this.ctx.sampleRate * 0.18;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(600, now);
    filter.frequency.linearRampToValueAtTime(150, now + 0.18);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.4, now);
    gain.gain.linearRampToValueAtTime(0.01, now + 0.18);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    noise.start(now);
  }

  public playPowerUpAppear() {
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const notes = [N.C4, N.E4, N.G4, N.C5, N.E5, N.G5, N.C6];
    const duration = 0.05;
    const now = this.ctx.currentTime;

    notes.forEach((freq, idx) => {
      const start = now + idx * duration;
      this.scheduleHarmonicSfxTone(freq, start, duration, 0.24, 'pulse25', 'square');
    });
  }

  public playPowerUpEat() {
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const notes = [
      N.B4, N.A4, N.B4, N.C5, N.D5, N.E5, N.F5, N.G5, N.A5, N.B5, N.C6
    ];
    const duration = 0.045;
    const now = this.ctx.currentTime;

    notes.forEach((freq, idx) => {
      const start = now + idx * duration;
      this.scheduleHarmonicSfxTone(freq, start, duration, 0.28, 'snesBrass', 'square');
    });
  }

  public play1Up() {
    this.resume();
    if (this.playOneShotRepoMidiJingle('1up')) return;
    this.lastPlayedMidiJingle = null;
    if (!this.ctx || !this.sfxGain) return;
    const notes = [N.E5, N.G5, N.E6, N.C6, N.D6, N.G6];
    const duration = 0.065;
    const now = this.ctx.currentTime;

    notes.forEach((freq, idx) => {
      const start = now + idx * duration;
      this.scheduleHarmonicSfxTone(freq, start, duration, 0.3, 'snesBrightPiano', 'square');
    });
  }

  public playPipe() {
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(300, now);
    osc.frequency.exponentialRampToValueAtTime(80, now + 0.35);

    gain.gain.setValueAtTime(0.4, now);
    gain.gain.linearRampToValueAtTime(0.01, now + 0.35);

    osc.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(now);
    osc.stop(now + 0.35);
  }

  public playDoor() {
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    // Creak + ethereal chime
    const osc1 = this.ctx.createOscillator();
    const gain1 = this.ctx.createGain();
    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(140, now);
    osc1.frequency.exponentialRampToValueAtTime(92, now + 0.14);
    gain1.gain.setValueAtTime(0.16, now);
    gain1.gain.exponentialRampToValueAtTime(0.01, now + 0.15);
    osc1.connect(gain1);
    gain1.connect(this.sfxGain);
    osc1.start(now);
    osc1.stop(now + 0.16);

    const osc2 = this.ctx.createOscillator();
    const gain2 = this.ctx.createGain();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(440, now + 0.06);
    osc2.frequency.exponentialRampToValueAtTime(660, now + 0.28);
    gain2.gain.setValueAtTime(0.001, now);
    gain2.gain.linearRampToValueAtTime(0.26, now + 0.07);
    gain2.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
    osc2.connect(gain2);
    gain2.connect(this.sfxGain);
    osc2.start(now + 0.05);
    osc2.stop(now + 0.31);
  }

  public playFireball() {
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(800, now);
    osc.frequency.linearRampToValueAtTime(250, now + 0.09);

    gain.gain.setValueAtTime(0.28, now);
    gain.gain.linearRampToValueAtTime(0.01, now + 0.09);

    osc.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(now);
    osc.stop(now + 0.09);
  }

  public playIllegalInstructionGlitch() {
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const glitchFreqs = [620, 145, 880, 95, 510, 72, 410, 55];
    glitchFreqs.forEach((freq, idx) => {
      const start = now + idx * 0.045;
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = idx % 2 === 0 ? 'sawtooth' : 'square';
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.linearRampToValueAtTime(Math.max(40, freq * 0.65), start + 0.042);

      gain.gain.setValueAtTime(0.32, start);
      gain.gain.linearRampToValueAtTime(0.02, start + 0.045);

      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(start);
      osc.stop(start + 0.045);
    });
  }

  public playDebugCycle() {
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.setValueAtTime(880, now + 0.025);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.linearRampToValueAtTime(0.01, now + 0.055);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  public playDebugRecover() {
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const notes = [N.C5, N.E5, N.G5, N.C6];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.05;
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.26, start);
      gain.gain.linearRampToValueAtTime(0.01, start + 0.06);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(start);
      osc.stop(start + 0.06);
    });
  }

  public playBowserFire() {
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    const bufferSize = Math.floor(this.ctx.sampleRate * 0.28);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(950, now);
    filter.frequency.exponentialRampToValueAtTime(180, now + 0.28);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.28);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    noise.start(now);
  }

  public playBridgeCollapse() {
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.55);

    gain.gain.setValueAtTime(0.35, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.55);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.55);
  }

  public playFlagpole() {
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(600, now);
    osc.frequency.linearRampToValueAtTime(150, now + 0.8);

    gain.gain.setValueAtTime(0.35, now);
    gain.gain.linearRampToValueAtTime(0.01, now + 0.85);

    osc.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(now);
    osc.stop(now + 0.85);
  }

  public playStageClear() {
    this.stopMusic();
    this.resume();
    if (this.playOneShotRepoMidiJingle('stage_clear')) return;
    this.lastPlayedMidiJingle = null;
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    const melody: Note[] = [
      [N.G4, 0.12], [N.C5, 0.12], [N.E5, 0.12], [N.G5, 0.12], [N.C6, 0.12], [N.E6, 0.24],
      [N.G6, 0.24], [N.E6, 0.3], [N.Gs4, 0.12], [N.C5, 0.12], [N.Ds5, 0.12], [N.Gs5, 0.12],
      [N.C6, 0.12], [N.Ds6, 0.24], [N.Gs6, 0.24], [N.Ds6, 0.3], [N.As4, 0.12], [N.D5, 0.12],
      [N.F5, 0.12], [N.As5, 0.12], [N.D6, 0.12], [N.F6, 0.24], [N.As6, 0.24], [N.B6, 0.5],
    ];

    let t = now;
    melody.forEach(([freq, dur]) => {
      this.scheduleHarmonicSfxTone(freq, t, dur, 0.27, 'snesBrass', 'square');
      t += dur + 0.02;
    });
  }

  public playKeyholeClear() {
    this.stopMusic();
    this.resume();
    if (this.playOneShotRepoMidiJingle('keyhole_clear')) return;
    this.lastPlayedMidiJingle = null;
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    // 1. Key lock-in click & golden chime (first ~0.2s)
    const lockClick: Note[] = [
      [N.E5, 0.045],
      [N.G5, 0.045],
      [N.C6, 0.09],
    ];
    let lockTime = now;
    lockClick.forEach(([freq, dur]) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, lockTime);
      gain.gain.setValueAtTime(0.24, lockTime);
      gain.gain.linearRampToValueAtTime(0.01, lockTime + dur);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(lockTime);
      osc.stop(lockTime + dur);
      lockTime += dur + 0.01;
    });

    // 2. Authentic SMW Keyhole / Secret Exit fanfare lead + warm bass harmony
    const lead: Note[] = [
      [N.B4, 0.11], [N.C5, 0.11], [N.D5, 0.11], [N.E5, 0.24],
      [N.REST, 0.06],
      [N.D5, 0.11], [N.E5, 0.11], [N.F5, 0.11], [N.G5, 0.26],
      [N.E5, 0.11], [N.D5, 0.11], [N.C5, 0.11], [N.D5, 0.14], [N.E5, 0.45],
    ];
    const bass: Note[] = [
      [N.G3, 0.22], [N.B3, 0.35],
      [N.REST, 0.06],
      [N.G3, 0.22], [N.C4, 0.37],
      [N.A3, 0.22], [N.G3, 0.25], [N.C4, 0.45],
    ];

    let leadTime = now + 0.18;
    lead.forEach(([freq, dur]) => {
      if (freq > 0) {
        const osc = this.ctx!.createOscillator();
        const gain = this.ctx!.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(freq, leadTime);
        gain.gain.setValueAtTime(0.28, leadTime);
        gain.gain.linearRampToValueAtTime(0.012, leadTime + dur);
        osc.connect(gain);
        gain.connect(this.sfxGain!);
        osc.start(leadTime);
        osc.stop(leadTime + dur);
      }
      leadTime += dur + 0.015;
    });

    let bassTime = now + 0.18;
    bass.forEach(([freq, dur]) => {
      if (freq > 0) {
        const osc = this.ctx!.createOscillator();
        const gain = this.ctx!.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, bassTime);
        gain.gain.setValueAtTime(0.32, bassTime);
        gain.gain.linearRampToValueAtTime(0.015, bassTime + dur);
        osc.connect(gain);
        gain.connect(this.sfxGain!);
        osc.start(bassTime);
        osc.stop(bassTime + dur);
      }
      bassTime += dur + 0.015;
    });
  }

  public playSmwWorldEntry() {
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    // Classic SMW overworld arrival arpeggio chime
    const notes: Note[] = [
      [N.C5, 0.075],
      [N.E5, 0.075],
      [N.G5, 0.075],
      [N.C6, 0.22],
    ];
    let t = now;
    notes.forEach(([freq, dur], idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = idx === notes.length - 1 ? 'triangle' : 'square';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(idx === notes.length - 1 ? 0.26 : 0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.008, t + dur);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + dur);
      t += 0.065;
    });

    const bass = this.ctx.createOscillator();
    const bassGain = this.ctx.createGain();
    bass.type = 'triangle';
    bass.frequency.setValueAtTime(N.C4, now);
    bass.frequency.setValueAtTime(N.G4, now + 0.195);
    bassGain.gain.setValueAtTime(0.22, now);
    bassGain.gain.exponentialRampToValueAtTime(0.008, now + 0.42);
    bass.connect(bassGain);
    bassGain.connect(this.sfxGain);
    bass.start(now);
    bass.stop(now + 0.42);
  }

  public playSmwCastleDestroy() {
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    // 1. Hero stomp thud onto the castle roof (0s)
    const stomp = this.ctx.createOscillator();
    const stompGain = this.ctx.createGain();
    stomp.type = 'triangle';
    stomp.frequency.setValueAtTime(220, now);
    stomp.frequency.exponentialRampToValueAtTime(55, now + 0.16);
    stompGain.gain.setValueAtTime(0.28, now);
    stompGain.gain.exponentialRampToValueAtTime(0.008, now + 0.17);
    stomp.connect(stompGain);
    stompGain.connect(this.sfxGain);
    stomp.start(now);
    stomp.stop(now + 0.17);

    // 2. Demolition explosion & crumbling brick rumble (0.38s - 1.55s)
    const burstStart = now + 0.36;
    const durSec = 1.2;
    const sampleCount = Math.floor(this.ctx.sampleRate * durSec);
    const noiseBuf = this.ctx.createBuffer(1, sampleCount, this.ctx.sampleRate);
    const ch = noiseBuf.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      const env = Math.pow(1 - i / sampleCount, 0.75);
      const pulse = 0.65 + 0.35 * Math.sin(i / 280);
      ch[i] = (Math.random() * 2 - 1) * env * pulse;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = noiseBuf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1150, burstStart);
    lp.frequency.exponentialRampToValueAtTime(140, burstStart + durSec);
    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.32, burstStart);
    noiseGain.gain.exponentialRampToValueAtTime(0.01, burstStart + durSec);
    noise.connect(lp);
    lp.connect(noiseGain);
    noiseGain.connect(this.sfxGain);
    noise.start(burstStart);
    noise.stop(burstStart + durSec);

    // 3. Celebratory victory arpeggio once the castle crumbles (1.65s)
    const chimeNotes: Note[] = [
      [N.G4, 0.08],
      [N.B4, 0.08],
      [N.D5, 0.08],
      [N.G5, 0.26],
    ];
    let ct = now + 1.62;
    chimeNotes.forEach(([freq, d], idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = idx === chimeNotes.length - 1 ? 'triangle' : 'square';
      osc.frequency.setValueAtTime(freq, ct);
      gain.gain.setValueAtTime(idx === chimeNotes.length - 1 ? 0.24 : 0.16, ct);
      gain.gain.exponentialRampToValueAtTime(0.008, ct + d);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(ct);
      osc.stop(ct + d);
      ct += 0.075;
    });
  }

  public playCountTick() {
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.linearRampToValueAtTime(440, now + 0.022);

    gain.gain.setValueAtTime(0.2, now);
    gain.gain.linearRampToValueAtTime(0.001, now + 0.022);

    osc.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(now);
    osc.stop(now + 0.022);
  }

  public playDeath() {
    this.stopMusic();
    this.resume();
    if (this.playOneShotRepoMidiJingle('death')) return;
    this.lastPlayedMidiJingle = null;
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    const notes: Note[] = [
      [N.B4, 0.12], [N.F5, 0.12], [N.REST, 0.08], [N.F5, 0.12],
      [N.F5, 0.15], [N.E5, 0.15], [N.D5, 0.15], [N.C5, 0.3],
    ];

    let t = now;
    notes.forEach(([freq, dur]) => {
      if (freq > 0) {
        const osc = this.ctx!.createOscillator();
        const gain = this.ctx!.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.35, t);
        gain.gain.linearRampToValueAtTime(0.01, t + dur);

        osc.connect(gain);
        gain.connect(this.sfxGain!);

        osc.start(t);
        osc.stop(t + dur);
      }
      t += dur + 0.02;
    });
  }

  public playGameOver() {
    this.stopMusic();
    if (this.commercialSuspended) return;
    this.init();
    if (this.playOneShotRepoMidiJingle('game_over')) return;
    this.lastPlayedMidiJingle = null;
    if (!this.ctx || !this.sfxGain) return;

    const scheduleNotes = () => {
      if (this.commercialSuspended || !this.ctx || !this.sfxGain) return;
      const now = this.ctx.currentTime;

      const notes: Note[] = [
        [N.C5, 0.15], [N.G4, 0.15], [N.E4, 0.2],
        [N.A4, 0.15], [N.B4, 0.15], [N.A4, 0.15], [N.Gs4, 0.15],
        [N.As4, 0.15], [N.Gs4, 0.15], [N.G4, 0.45],
      ];

      let t = now;
      notes.forEach(([freq, dur]) => {
        const osc = this.ctx!.createOscillator();
        const gain = this.ctx!.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.3, t);
        gain.gain.linearRampToValueAtTime(0.01, t + dur);

        osc.connect(gain);
        gain.connect(this.sfxGain!);

        osc.start(t);
        osc.stop(t + dur);
        t += dur + 0.03;
      });
    };

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().then(scheduleNotes).catch(() => {});
    } else {
      scheduleNotes();
    }
  }

  public playPause() {
    if (this.isMuted || !this.ctx || !this.sfxGain) return;
    this.resume();
    const notes = [1318.51, 1046.5, 1318.51, 1046.5];
    let t = this.ctx.currentTime;
    notes.forEach(freq => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.01, t + 0.055);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.06);
      t += 0.06;
    });
  }

  public setMusicPaused(paused: boolean) {
    if (paused) {
      this.musicPaused = true;
      this.stopMusicSequence();
    } else if (this.musicPaused) {
      this.musicPaused = false;
      if (
        !this.commercialSuspended &&
        (this.musicEnabled || this.soundTestBypassMusicDisable) &&
        this.currentTrack !== 'none'
      ) {
        if (this.activeCustomMidi && this.activeCustomMidi.notes.length > 0) {
          this.startCustomMidiScheduler();
        } else {
          this.playNextMusicSlice();
        }
      }
    }
  }

  // --- BACKGROUND MUSIC ENGINE ---

  public playNoteBlockBounce() {
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(392, now);
    osc.frequency.setValueAtTime(523.25, now + 0.045);
    osc.frequency.setValueAtTime(659.25, now + 0.09);
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.22);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  private startTrackPlaybackInternal(track: RepoMusicTrack) {
    this.isStartingTrack = true;
    try {
      this.activeCustomMidi = null;
      this.activeMidiSource = 'none';
      this.currentTrack = track;
      this.musicPaused = false;
      const repoDigitalSeq = this.resolveTrackDigitalHdState(track);
      if (!(this.musicEnabled || this.soundTestBypassMusicDisable) || this.commercialSuspended) return;
      this.stopMusicSequence();
      this.resume({ skipAutoResumeMusic: true });

      // Tenta executar o arquivo .mid padrão correspondente no repositório (ou .seq digital se ativo);
      // na presença de arquivo digital (.spc, .brr, .sf2, .xa, etc.) do mesmo nome em sua pasta *Levels,
      // o modo HD é ativado automaticamente com as amostras decodificadas.
      const repoMidi = getRepositoryDefaultMidiBgm(track);
      const chosenBgm =
        this.digitalAudioMode === 'digital_only' && repoDigitalSeq
          ? repoDigitalSeq
          : repoMidi && repoMidi.notes.length > 0
          ? repoMidi
          : repoDigitalSeq;
      if (chosenBgm && chosenBgm.notes.length > 0) {
        this.activeCustomMidi = chosenBgm;
        this.activeMidiSource = 'repo_midi';
        this.startCustomMidiScheduler();
        return;
      }

      if (track === 'overworld') {
        this.initOverworldMusic();
      } else if (track === 'underground') {
        this.initUndergroundMusic();
      } else if (track === 'underwater') {
        this.initUnderwaterMusic();
      } else if (track === 'castle') {
        this.initCastleMusic();
      } else if (track === 'ghost_house') {
        this.initGhostHouseMusic();
      } else if (track === 'desert') {
        this.initDesertMusic();
      } else if (track === 'snow') {
        this.initSnowMusic();
      } else if (track === 'sky') {
        this.initSkyMusic();
      } else if (track === 'forest') {
        this.initForestMusic();
      } else if (track === 'volcano') {
        this.initVolcanoMusic();
      } else if (track === 'night') {
        this.initNightMusic();
      } else if (track === 'sunset') {
        this.initSunsetMusic();
      } else if (track === 'star_world') {
        this.initStarWorldMusic();
      } else if (track === 'bonus') {
        this.initBonusMusic();
      } else if (track === 'starman') {
        this.initStarmanMusic();
      } else if (track === 'credits') {
        this.initCreditsMusic();
      }
    } finally {
      this.isStartingTrack = false;
    }
  }

  public playCustomMidi(bgm: CustomMidiBgm, options?: { bypassMusicDisabled?: boolean }) {
    if (!bgm || bgm.notes.length === 0) return;
    this.isStartingTrack = true;
    try {
      this.soundTestBypassMusicDisable = Boolean(options?.bypassMusicDisabled);
      this.activeCustomMidi = bgm;
      this.activeMidiSource = 'custom_midi';
      this.currentTrack = 'custom_midi';
      this.musicPaused = false;
      if (!(this.musicEnabled || this.soundTestBypassMusicDisable) || this.commercialSuspended) return;
      this.stopMusicSequence();
      this.resume({ skipAutoResumeMusic: true });
      this.startCustomMidiScheduler();
    } finally {
      this.isStartingTrack = false;
    }
  }

  public getAudioCurrentTime(): number | null {
    return this.ctx ? this.ctx.currentTime : null;
  }

  public async ensureAudioRunning(): Promise<boolean> {
    if (this.commercialSuspended) return false;
    this.init();
    if (!this.ctx) return false;
    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        return false;
      }
    }
    return this.ctx.state === 'running';
  }

  public previewSingleMidiNote(note: MidiBgmNote, targetAudioTime?: number) {
    if (this.commercialSuspended || this.isMuted) return;
    this.init();
    if (!this.ctx || !this.musicGain) return;
    const play = () => {
      if (!this.ctx || !this.musicGain || this.commercialSuspended || this.isMuted) return;
      const now = this.ctx.currentTime;
      const playAt =
        typeof targetAudioTime === 'number' && Number.isFinite(targetAudioTime)
          ? Math.max(now + 0.002, targetAudioTime)
          : now + 0.005;
      if (note.r === 3) {
        this.triggerMidiDrumHit(playAt, note);
      } else {
        this.triggerMidiMelodicVoice(playAt, note);
      }
    };
    if (this.ctx.state === 'suspended') {
      if (typeof targetAudioTime === 'number') {
        // Skip scheduling stale lookahead timestamps while suspended; caller awaits ensureAudioRunning()
        return;
      }
      this.ctx.resume().then(play).catch(() => {});
    } else {
      play();
    }
  }

  public playMusic(track: RepoMusicTrack) {
    this.soundTestBypassMusicDisable = false;
    this.startTrackPlaybackInternal(track);
  }

  public playSoundTestMusic(track: RepoMusicTrack) {
    if (this.commercialSuspended) return;
    this.soundTestBypassMusicDisable = true;
    this.startTrackPlaybackInternal(track);
  }

  public playSoundTestJingle(
    jingleId: 'jingle_stage_clear' | 'jingle_keyhole_clear' | 'jingle_death' | 'jingle_game_over'
  ) {
    if (this.commercialSuspended) return;
    this.soundTestBypassMusicDisable = false;
    if (jingleId === 'jingle_stage_clear') {
      this.playStageClear();
    } else if (jingleId === 'jingle_keyhole_clear') {
      this.playKeyholeClear();
    } else if (jingleId === 'jingle_death') {
      this.playDeath();
    } else if (jingleId === 'jingle_game_over') {
      this.playGameOver();
    }
  }

  public playSoundTestCustomMidi(bgm: CustomMidiBgm, matchStem?: string) {
    if (this.commercialSuspended || !bgm || bgm.notes.length === 0) return;
    if (matchStem) {
      this.resolveTrackDigitalHdState(matchStem);
    }
    this.playCustomMidi(bgm, { bypassMusicDisabled: true });
  }

  public playSoundTestDigitalFile(entry: RepoDigitalAssetEntry) {
    if (this.commercialSuspended) return;
    this.soundTestBypassMusicDisable = true;
    if (this.digitalAudioMode === 'midi_only') {
      this.setDigitalAudioMode('hybrid');
    }
    this.activeRepoDigitalAssets = [entry];
    this.hdActivatedByRepoFile = true;
    this.pendingRepoTrackSamples = entry.parsed.samples;
    this.digitalBufferBank?.setRepoTrackSamples(entry.parsed.samples);
    this.syncDspHdState();

    const mappedStem = entry.canonicalStem || entry.normalizedStem;
    const isTrack = (REPO_MIDI_TRACKS as readonly string[]).includes(mappedStem);
    const isJingle = (REPO_MIDI_JINGLES as readonly string[]).includes(mappedStem);

    if (entry.parsed.sequenceMidi && entry.parsed.sequenceMidi.notes.length > 0) {
      this.playCustomMidi(entry.parsed.sequenceMidi, { bypassMusicDisabled: true });
      this.activeRepoDigitalAssets = [entry];
      this.hdActivatedByRepoFile = true;
      return;
    }

    if (isTrack) {
      this.startTrackPlaybackInternal(mappedStem as RepoMusicTrack);
      // Pin the explicitly selected file first so multiple files with the same stem test cleanly
      this.activeRepoDigitalAssets = [
        entry,
        ...this.activeRepoDigitalAssets.filter(
          (a) => !(a.folder === entry.folder && a.fileName === entry.fileName)
        ),
      ];
      this.pendingRepoTrackSamples = entry.parsed.samples;
      this.digitalBufferBank?.setRepoTrackSamples(entry.parsed.samples);
      this.hdActivatedByRepoFile = true;
      this.syncDspHdState();
      return;
    }

    if (isJingle) {
      this.playOneShotRepoMidiJingle(mappedStem as RepoMidiJingleId);
      return;
    }

    // Standalone digital file (.spc, .brr, .sf2, .xa, .str, .dat, .pak, .iso, .vb, .vh) without matching .midi:
    // synthesize an audible HD phrase stepping through all decoded PCM samples.
    const phraseMidiNotes = [60, 64, 67, 71, 72, 67, 64, 60];
    const auditionNotes: MidiBgmNote[] = phraseMidiNotes.map((m, idx) => ({
      t: Number((idx * 0.28).toFixed(3)),
      d: 0.24,
      m,
      v: 0.9,
      r: 0,
      p: 0,
      echo: 0.3,
    }));
    const auditionBgm: CustomMidiBgm = {
      name: `${entry.folder}/${entry.fileName}`,
      bpm: 108,
      durationSec: Number((phraseMidiNotes.length * 0.28).toFixed(3)),
      notes: auditionNotes,
      experimental: true,
    };
    this.playCustomMidi(auditionBgm, { bypassMusicDisabled: true });
    this.activeRepoDigitalAssets = [entry];
    this.hdActivatedByRepoFile = true;
    this.pendingRepoTrackSamples = entry.parsed.samples;
    this.digitalBufferBank?.setRepoTrackSamples(entry.parsed.samples);
    this.syncDspHdState();
  }

  public previewRepoDigitalAssetSample(entry: RepoDigitalAssetEntry, sampleIndex = 0): boolean {
    if (this.commercialSuspended || this.isMuted) return false;
    this.init();
    if (!this.ctx || !this.digitalBufferBank || typeof this.ctx.createBufferSource !== 'function') {
      return false;
    }
    const sample = entry.parsed.samples[sampleIndex] || entry.parsed.samples[0];
    if (!sample) return false;
    const buf = this.digitalBufferBank.getAudioBuffer(sample);
    if (!buf) return false;
    const play = () => {
      if (!this.ctx || this.commercialSuspended || this.isMuted) return;
      const now = this.ctx.currentTime + 0.01;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.42, now);
      src.connect(g);
      const disconnect = this.connectMusicOut(g, 0, 0.2, 0.15);
      src.onended = () => disconnect();
      src.start(now);
      src.stop(now + Math.min(2.4, Math.max(0.25, buf.duration)));
    };
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().then(play).catch(() => {});
    } else {
      play();
    }
    return true;
  }

  public stopSoundTest() {
    this.soundTestBypassMusicDisable = false;
    this.stopMusic();
  }

  public stopMusic() {
    this.soundTestBypassMusicDisable = false;
    this.activeCustomMidi = null;
    this.activeMidiSource = 'none';
    this.currentTrack = 'none';
    this.musicPaused = false;
    this.activeRepoDigitalAssets = [];
    this.hdActivatedByRepoFile = false;
    this.pendingRepoTrackSamples = [];
    this.digitalBufferBank?.clearRepoTrackSamples();
    this.syncDspHdState();
    this.stopMusicSequence();
  }

  private getMusicTargetNode(): AudioNode | null {
    return this.musicBusGain || this.musicGain;
  }

  public stopActiveVoices() {
    const stopAt = this.ctx ? this.ctx.currentTime + 0.015 : 0;
    for (const v of this.activeMusicVoices) {
      try {
        v.stop(stopAt);
      } catch {
        // Ignore stopped voices
      }
    }
    this.activeMusicVoices.clear();
  }

  private registerActiveMusicVoice(
    expiresAt: number,
    stopFn: (atTime: number) => void,
    role: 0 | 1 | 2 | 3 = 0
  ): { stop: (atTime: number) => void; expiresAt: number; role: 0 | 1 | 2 | 3 } | null {
    if (!this.ctx) return null;
    const now = this.ctx.currentTime;
    for (const v of this.activeMusicVoices) {
      if (v.expiresAt < now) {
        this.activeMusicVoices.delete(v);
      }
    }
    const pickVictim = () => {
      for (const targetRole of [3, 2, 1, 0] as const) {
        for (const v of this.activeMusicVoices) {
          if (v.role === targetRole) return v;
        }
      }
      return this.activeMusicVoices.values().next().value;
    };
    while (this.activeMusicVoices.size >= SoundEngine.MAX_ACTIVE_MUSIC_VOICES) {
      const victim = pickVictim();
      if (!victim) break;
      this.activeMusicVoices.delete(victim);
      try {
        victim.stop(now + 0.012);
      } catch {
        // Ignore already-stopped nodes
      }
    }
    const entry = { stop: stopFn, expiresAt, role };
    this.activeMusicVoices.add(entry);
    return entry;
  }

  private connectMusicOut(
    node: AudioNode,
    pan: number,
    echoAmount = 0.35,
    chorusAmount = 0
  ): () => void {
    const dest = this.getMusicTargetNode();
    if (!this.ctx || !dest) return () => {};
    let outSource: AudioNode = node;
    const nodesToDisconnect: AudioNode[] = [node];

    if (Math.abs(pan) >= 0.04 && typeof this.ctx.createStereoPanner === 'function') {
      try {
        const panner = this.ctx.createStereoPanner();
        panner.pan.setValueAtTime(Math.max(-0.92, Math.min(0.92, pan)), this.ctx.currentTime);
        node.connect(panner);
        outSource = panner;
        nodesToDisconnect.push(panner);
      } catch {
        outSource = node;
      }
    }

    outSource.connect(dest);

    if (this.snesDspBus && echoAmount > 0.03 && this.snesEchoMode !== 'off') {
      try {
        const send = this.ctx.createGain();
        send.gain.setValueAtTime(Math.max(0, Math.min(1, echoAmount)), this.ctx.currentTime);
        outSource.connect(send);
        send.connect(this.snesDspBus.echoSendInput);
        nodesToDisconnect.push(send);
      } catch {
        // Ignore echo routing errors
      }
    }

    if (
      this.ultraSynthEnabled &&
      this.snesDspBus?.chorusSendInput &&
      chorusAmount > 0.04 &&
      this.snesEchoMode !== 'off'
    ) {
      try {
        const cSend = this.ctx.createGain();
        cSend.gain.setValueAtTime(Math.max(0, Math.min(1, chorusAmount)), this.ctx.currentTime);
        outSource.connect(cSend);
        cSend.connect(this.snesDspBus.chorusSendInput);
        nodesToDisconnect.push(cSend);
      } catch {
        // Ignore chorus routing errors
      }
    }

    let cleaned = false;
    return () => {
      if (cleaned) return;
      cleaned = true;
      for (const n of nodesToDisconnect) {
        try {
          if (typeof n.disconnect === 'function') {
            n.disconnect();
          }
        } catch {
          // Ignore disconnect errors
        }
      }
    };
  }

  private stopMusicSequence() {
    if (this.musicTimer !== null) {
      clearTimeout(this.musicTimer);
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.customMidiTimer !== null) {
      clearInterval(this.customMidiTimer);
      this.customMidiTimer = null;
    }
    this.stopActiveVoices();
  }

  private triggerDigitalSampleLayer(
    playAt: number,
    dur: number,
    midiNote: number,
    vel: number,
    pan: number,
    echoAmt: number,
    chorusAmt: number,
    family: DigitalSampleFamily,
    isStandalone: boolean
  ): boolean {
    if (
      !this.ctx ||
      !this.digitalBufferBank ||
      !this.isDigitalAudioUltraHdEnabled() ||
      typeof this.ctx.createBufferSource !== 'function'
    ) {
      return false;
    }
    const sample = this.digitalBufferBank.findBestSample(family, {
      allowSmt: true,
      allowGew: true,
    });
    if (!sample) return false;
    const buffer = this.digitalBufferBank.getAudioBuffer(sample);
    if (!buffer || buffer.duration <= 0) return false;

    try {
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      const semitones = family.startsWith('drum_') ? 0 : midiNote - sample.baseMidiNote;
      const rate = Math.max(0.25, Math.min(4, Math.pow(2, semitones / 12)));
      if (src.playbackRate && typeof src.playbackRate.setValueAtTime === 'function') {
        src.playbackRate.setValueAtTime(rate, playAt);
      }
      if (!family.startsWith('drum_') && sample.loopStart !== undefined && sample.loopEnd !== undefined && sample.loopEnd > sample.loopStart) {
        src.loop = true;
        src.loopStart = sample.loopStart / sample.sampleRate;
        src.loopEnd = sample.loopEnd / sample.sampleRate;
      }

      const layerGain = this.ctx.createGain();
      const peakAmp = (isStandalone ? 0.34 : 0.14) * vel;
      const attack = family.startsWith('drum_') ? 0.002 : 0.008;
      const stopAt = playAt + Math.max(0.05, dur + (family.startsWith('drum_') ? 0.08 : 0.14));
      layerGain.gain.setValueAtTime(0.001, playAt);
      layerGain.gain.linearRampToValueAtTime(peakAmp, playAt + attack);
      layerGain.gain.exponentialRampToValueAtTime(0.001, stopAt);

      src.connect(layerGain);
      const disconnect = this.connectMusicOut(layerGain, pan, echoAmt, chorusAmt);
      src.start(playAt);
      src.stop(stopAt + 0.01);

      const entry = this.registerActiveMusicVoice(
        stopAt + 0.015,
        t => {
          try {
            layerGain.gain.cancelScheduledValues(0);
            layerGain.gain.setValueAtTime(0.0001, t);
            src.stop(Math.max(playAt + 0.002, t + 0.014));
          } catch {
            // Ignore
          }
          disconnect();
        },
        family.startsWith('drum_') ? 3 : 0
      );
      src.onended = () => {
        if (entry) this.activeMusicVoices.delete(entry);
        disconnect();
      };
      return true;
    } catch {
      return false;
    }
  }

  private triggerMidiDrumHit(playAt: number, note: MidiBgmNote) {
    if (!this.ctx || !this.getMusicTargetNode()) return;
    const m = note.m;
    const vel = Math.max(0.15, Math.min(1, note.v));
    const pan = note.pan ?? (m === 42 || m === 44 || m === 46 ? 0.28 : m === 49 || m === 57 ? -0.32 : m === 51 ? 0.34 : 0);
    const echoAmt = note.echo ?? (m === 38 || m === 39 || m === 40 || (m >= 49 && m <= 59) ? 0.42 : 0.1);
    const noiseBuf = this.getOrCreateNoiseBuffer();

    if (this.isDigitalAudioUltraHdEnabled()) {
      const drumFamily: DigitalSampleFamily =
        m === 35 || m === 36
          ? 'drum_kick'
          : m === 42 || m === 44 || m === 46
          ? 'drum_hat'
          : m === 49 || m === 51 || m === 52 || m === 55 || m === 57
          ? 'drum_cymbal'
          : m === 41 || m === 43 || m === 45 || m === 47 || m === 48 || m === 50
          ? 'drum_tom'
          : 'drum_snare';
      const digitalOnly = this.digitalAudioMode === 'digital_only';
      const firedDigital = this.triggerDigitalSampleLayer(
        playAt,
        0.22,
        m,
        vel,
        pan,
        echoAmt,
        0,
        drumFamily,
        digitalOnly
      );
      if (digitalOnly && firedDigital) {
        return;
      }
    }

    const silenceGain = (g: GainNode, t: number) => {
      try {
        g.gain.cancelScheduledValues(0);
        g.gain.setValueAtTime(0.0001, t);
      } catch {
        // Ignore AudioParam timing errors
      }
    };

    const bindDrumCleanup = (
      primaryNode: OscillatorNode | AudioBufferSourceNode,
      expiresAt: number,
      stopAll: (t: number) => void,
      disconnectAll: () => void
    ) => {
      const entry = this.registerActiveMusicVoice(
        expiresAt,
        t => {
          stopAll(Math.max(playAt + 0.002, t));
          if (typeof window !== 'undefined' && typeof window.setTimeout === 'function') {
            window.setTimeout(disconnectAll, 35);
          } else {
            disconnectAll();
          }
        },
        3
      );
      if ('onended' in primaryNode) {
        primaryNode.onended = () => {
          if (entry) this.activeMusicVoices.delete(entry);
          disconnectAll();
        };
      }
    };

    // 1. Acoustic / Electric Kick (35, 36): punchy sub drop + 64-bit studio sub-harmonic punch + transient beater click
    if (m === 35 || m === 36) {
      const profilePunch =
        this.snesSynthProfile === 'workstation_128bit'
          ? 1.13
          : this.snesSynthProfile === 'arcade_fm'
          ? 1.12
          : this.snesSynthProfile === 'workstation_64bit'
          ? 1.1
          : this.snesSynthProfile === 'workstation_32bit'
          ? 1.08
          : this.snesSynthProfile === 'symphonic_ultra'
          ? 1.04
          : 1.0;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(m === 36 ? 182 : 154, playAt);
      osc.frequency.exponentialRampToValueAtTime(41, playAt + 0.115);
      gain.gain.setValueAtTime(0.001, playAt);
      gain.gain.linearRampToValueAtTime(0.44 * vel * profilePunch, playAt + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.001, playAt + 0.17);
      osc.connect(gain);
      const disconnectMain = this.connectMusicOut(gain, pan, 0.04);
      osc.start(playAt);
      osc.stop(playAt + 0.18);

      const clickOsc = this.ctx.createOscillator();
      const clickGain = this.ctx.createGain();
      clickOsc.type = 'triangle';
      clickOsc.frequency.setValueAtTime(m === 36 ? 1240 : 1080, playAt);
      clickOsc.frequency.exponentialRampToValueAtTime(175, playAt + 0.026);
      clickGain.gain.setValueAtTime(0.24 * vel, playAt);
      clickGain.gain.exponentialRampToValueAtTime(0.001, playAt + 0.03);
      clickOsc.connect(clickGain);
      const disconnectClick = this.connectMusicOut(clickGain, pan, 0.04);
      clickOsc.start(playAt);
      clickOsc.stop(playAt + 0.034);

      let subBodyOsc: OscillatorNode | null = null;
      let subBodyGain: GainNode | null = null;
      let disconnectSubBody: (() => void) | null = null;
      if (this.ultraSynthEnabled) {
        subBodyOsc = this.ctx.createOscillator();
        subBodyGain = this.ctx.createGain();
        subBodyOsc.type = 'triangle';
        subBodyOsc.frequency.setValueAtTime(92, playAt);
        subBodyOsc.frequency.exponentialRampToValueAtTime(46, playAt + 0.14);
        subBodyGain.gain.setValueAtTime(0.001, playAt);
        subBodyGain.gain.linearRampToValueAtTime(0.14 * vel, playAt + 0.005);
        subBodyGain.gain.exponentialRampToValueAtTime(0.001, playAt + 0.16);
        subBodyOsc.connect(subBodyGain);
        disconnectSubBody = this.connectMusicOut(subBodyGain, pan, 0.02);
        subBodyOsc.start(playAt);
        subBodyOsc.stop(playAt + 0.17);
      }

      bindDrumCleanup(
        osc,
        playAt + 0.18,
        t => {
          silenceGain(gain, t);
          silenceGain(clickGain, t);
          if (subBodyGain) silenceGain(subBodyGain, t);
          try {
            osc.stop(t);
          } catch {
            // Ignore
          }
          try {
            clickOsc.stop(t);
          } catch {
            // Ignore
          }
          if (subBodyOsc) {
            try {
              subBodyOsc.stop(t);
            } catch {
              // Ignore
            }
          }
        },
        () => {
          disconnectMain();
          disconnectClick();
          disconnectSubBody?.();
        }
      );
      return;
    }

    // 2. Closed / Pedal Hi-Hat (42, 44) & Open Hi-Hat (46): Dual metallic partials + crisp HP noise
    if (m === 42 || m === 44 || m === 46) {
      const isOpen = m === 46;
      const dur = isOpen ? 0.27 : 0.056;
      const stops: Array<(t: number) => void> = [];
      const disconnects: Array<() => void> = [];

      const hatWave = this.snesWavetableBank?.getWave('metallicHat');
      const mOsc = this.ctx.createOscillator();
      if (hatWave && typeof mOsc.setPeriodicWave === 'function') {
        mOsc.setPeriodicWave(hatWave);
      } else {
        mOsc.type = 'square';
      }
      mOsc.frequency.setValueAtTime(365, playAt);
      const hpMetal = this.ctx.createBiquadFilter();
      hpMetal.type = 'highpass';
      hpMetal.frequency.setValueAtTime(6400, playAt);
      const mGain = this.ctx.createGain();
      mGain.gain.setValueAtTime(0.001, playAt);
      mGain.gain.linearRampToValueAtTime((isOpen ? 0.14 : 0.12) * vel, playAt + 0.002);
      mGain.gain.exponentialRampToValueAtTime(0.001, playAt + dur);
      mOsc.connect(hpMetal);
      hpMetal.connect(mGain);
      disconnects.push(this.connectMusicOut(mGain, pan, echoAmt));
      mOsc.start(playAt);
      mOsc.stop(playAt + dur + 0.01);
      stops.push(t => {
        silenceGain(mGain, t);
        mOsc.stop(t);
      });

      if (this.ultraSynthEnabled) {
        const mOsc2 = this.ctx.createOscillator();
        if (hatWave && typeof mOsc2.setPeriodicWave === 'function') {
          mOsc2.setPeriodicWave(hatWave);
        } else {
          mOsc2.type = 'square';
        }
        mOsc2.frequency.setValueAtTime(542, playAt);
        const hpMetal2 = this.ctx.createBiquadFilter();
        hpMetal2.type = 'highpass';
        hpMetal2.frequency.setValueAtTime(7600, playAt);
        const mGain2 = this.ctx.createGain();
        mGain2.gain.setValueAtTime(0.001, playAt);
        mGain2.gain.linearRampToValueAtTime((isOpen ? 0.095 : 0.08) * vel, playAt + 0.002);
        mGain2.gain.exponentialRampToValueAtTime(0.001, playAt + dur * 0.92);
        mOsc2.connect(hpMetal2);
        hpMetal2.connect(mGain2);
        disconnects.push(this.connectMusicOut(mGain2, Math.max(-1, Math.min(1, pan + 0.08)), echoAmt));
        mOsc2.start(playAt);
        mOsc2.stop(playAt + dur + 0.01);
        stops.push(t => {
          silenceGain(mGain2, t);
          mOsc2.stop(t);
        });
      }

      if (noiseBuf) {
        const src = this.ctx.createBufferSource();
        src.buffer = noiseBuf;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(isOpen ? 7200 : 8200, playAt);
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.001, playAt);
        gain.gain.linearRampToValueAtTime((isOpen ? 0.14 : 0.12) * vel, playAt + 0.002);
        gain.gain.exponentialRampToValueAtTime(0.001, playAt + dur);
        src.connect(hp);
        hp.connect(gain);
        disconnects.push(this.connectMusicOut(gain, pan, echoAmt));
        src.start(playAt);
        src.stop(playAt + dur + 0.01);
        stops.push(t => {
          silenceGain(gain, t);
          src.stop(t);
        });
      }

      bindDrumCleanup(
        mOsc,
        playAt + dur + 0.015,
        t => {
          for (const fn of stops) {
            try {
              fn(t);
            } catch {
              // Ignore
            }
          }
        },
        () => {
          for (const d of disconnects) d();
        }
      );
      return;
    }

    // 3. Hand Clap (39): Quad-burst SMW/SNES studio clap
    if (m === 39 && noiseBuf) {
      const burstOffsets = [0, 0.011, 0.022, 0.034];
      const stops: Array<(t: number) => void> = [];
      const disconnects: Array<() => void> = [];
      let lastSrc: AudioBufferSourceNode | null = null;
      burstOffsets.forEach((off, idx) => {
        const start = playAt + off;
        const tail = idx === burstOffsets.length - 1 ? 0.16 : 0.016;
        const src = this.ctx!.createBufferSource();
        src.buffer = noiseBuf;
        const bp = this.ctx!.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(idx === burstOffsets.length - 1 ? 1480 : 1380, start);
        bp.Q.setValueAtTime(1.4, start);
        const g = this.ctx!.createGain();
        g.gain.setValueAtTime(0.001, start);
        g.gain.linearRampToValueAtTime((idx === burstOffsets.length - 1 ? 0.23 : 0.16) * vel, start + 0.002);
        g.gain.exponentialRampToValueAtTime(0.001, start + tail);
        src.connect(bp);
        bp.connect(g);
        disconnects.push(this.connectMusicOut(g, pan, echoAmt));
        src.start(start);
        src.stop(start + tail + 0.01);
        lastSrc = src;
        stops.push(t => {
          silenceGain(g, t);
          src.stop(Math.max(start + 0.002, t));
        });
      });
      if (lastSrc) {
        bindDrumCleanup(
          lastSrc,
          playAt + 0.21,
          t => {
            for (const fn of stops) {
              try {
                fn(t);
              } catch {
                // Ignore
              }
            }
          },
          () => {
            for (const d of disconnects) d();
          }
        );
      }
      return;
    }

    // 4. Snare / Electric Snare / Side Stick (37, 38, 40)
    if (m === 37 || m === 38 || m === 40) {
      const stops: Array<(t: number) => void> = [];
      const disconnects: Array<() => void> = [];
      const isRim = m === 37;
      if (noiseBuf && !isRim) {
        const src = this.ctx.createBufferSource();
        src.buffer = noiseBuf;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(m === 40 ? 2350 : 1950, playAt);
        bp.Q.setValueAtTime(0.95, playAt);
        const nGain = this.ctx.createGain();
        nGain.gain.setValueAtTime(0.001, playAt);
        nGain.gain.linearRampToValueAtTime(0.28 * vel, playAt + 0.002);
        nGain.gain.exponentialRampToValueAtTime(0.001, playAt + 0.18);
        src.connect(bp);
        bp.connect(nGain);
        disconnects.push(this.connectMusicOut(nGain, pan, echoAmt));
        src.start(playAt);
        src.stop(playAt + 0.19);
        stops.push(t => {
          silenceGain(nGain, t);
          src.stop(t);
        });

        if (this.ultraSynthEnabled) {
          const snapSrc = this.ctx.createBufferSource();
          snapSrc.buffer = noiseBuf;
          const snapHp = this.ctx.createBiquadFilter();
          snapHp.type = 'highpass';
          snapHp.frequency.setValueAtTime(4800, playAt);
          const snapGain = this.ctx.createGain();
          snapGain.gain.setValueAtTime(0.001, playAt);
          const snapAmp =
            this.snesSynthProfile === 'workstation_128bit'
              ? 0.185
              : this.snesSynthProfile === 'workstation_64bit'
              ? 0.175
              : this.snesSynthProfile === 'workstation_32bit'
              ? 0.165
              : 0.15;
          snapGain.gain.linearRampToValueAtTime(snapAmp * vel, playAt + 0.002);
          snapGain.gain.exponentialRampToValueAtTime(0.001, playAt + 0.082);
          snapSrc.connect(snapHp);
          snapHp.connect(snapGain);
          disconnects.push(this.connectMusicOut(snapGain, pan, echoAmt));
          snapSrc.start(playAt);
          snapSrc.stop(playAt + 0.09);
          stops.push(t => {
            silenceGain(snapGain, t);
            snapSrc.stop(t);
          });
        }
      }

      const osc = this.ctx.createOscillator();
      const oGain = this.ctx.createGain();
      osc.type = isRim ? 'square' : 'triangle';
      osc.frequency.setValueAtTime(isRim ? 820 : m === 40 ? 225 : 205, playAt);
      osc.frequency.exponentialRampToValueAtTime(isRim ? 410 : 115, playAt + (isRim ? 0.032 : 0.088));
      oGain.gain.setValueAtTime(0.001, playAt);
      oGain.gain.linearRampToValueAtTime((isRim ? 0.2 : 0.23) * vel, playAt + 0.002);
      oGain.gain.exponentialRampToValueAtTime(0.001, playAt + (isRim ? 0.04 : 0.105));
      osc.connect(oGain);
      disconnects.push(this.connectMusicOut(oGain, pan, echoAmt));
      osc.start(playAt);
      osc.stop(playAt + 0.115);
      stops.push(t => {
        silenceGain(oGain, t);
        osc.stop(t);
      });

      if (this.ultraSynthEnabled && !isRim) {
        const shellOsc = this.ctx.createOscillator();
        const shellGain = this.ctx.createGain();
        shellOsc.type = 'sine';
        shellOsc.frequency.setValueAtTime(m === 40 ? 348 : 318, playAt);
        shellOsc.frequency.exponentialRampToValueAtTime(176, playAt + 0.055);
        shellGain.gain.setValueAtTime(0.001, playAt);
        shellGain.gain.linearRampToValueAtTime(0.11 * vel, playAt + 0.002);
        shellGain.gain.exponentialRampToValueAtTime(0.001, playAt + 0.065);
        shellOsc.connect(shellGain);
        disconnects.push(this.connectMusicOut(shellGain, pan, echoAmt));
        shellOsc.start(playAt);
        shellOsc.stop(playAt + 0.072);
        stops.push(t => {
          silenceGain(shellGain, t);
          shellOsc.stop(t);
        });
      }

      bindDrumCleanup(
        osc,
        playAt + 0.19,
        t => {
          for (const fn of stops) {
            try {
              fn(t);
            } catch {
              // Ignore
            }
          }
        },
        () => {
          for (const d of disconnects) d();
        }
      );
      return;
    }

    // 5. Crash / Ride / Ride Bell / Splash / China Cymbals (49, 51, 52, 53, 55, 57, 59)
    if (m >= 49 && m <= 59 && m !== 50 && m !== 54 && m !== 56 && m !== 58) {
      const isRideBell = m === 53;
      const isRide = m === 51 || m === 59 || isRideBell;
      const dur = isRide ? 0.38 : 0.52;
      const stops: Array<(t: number) => void> = [];
      const disconnects: Array<() => void> = [];
      const hatWave = this.snesWavetableBank?.getWave('metallicHat');
      const mOsc = this.ctx.createOscillator();
      if (hatWave && typeof mOsc.setPeriodicWave === 'function') {
        mOsc.setPeriodicWave(hatWave);
      } else {
        mOsc.type = 'sawtooth';
      }
      const metalBaseFreq = isRideBell ? 560 : m === 51 || m === 59 ? 415 : 295;
      mOsc.frequency.setValueAtTime(metalBaseFreq, playAt);
      const hpMetal = this.ctx.createBiquadFilter();
      hpMetal.type = 'highpass';
      hpMetal.frequency.setValueAtTime(isRide ? 3900 : 4800, playAt);
      const mGain = this.ctx.createGain();
      mGain.gain.setValueAtTime(0.001, playAt);
      mGain.gain.linearRampToValueAtTime((isRideBell ? 0.17 : 0.15) * vel, playAt + 0.004);
      mGain.gain.exponentialRampToValueAtTime(0.001, playAt + dur);
      mOsc.connect(hpMetal);
      hpMetal.connect(mGain);
      disconnects.push(this.connectMusicOut(mGain, pan, Math.max(0.45, echoAmt)));
      mOsc.start(playAt);
      mOsc.stop(playAt + dur + 0.01);
      stops.push(t => {
        silenceGain(mGain, t);
        mOsc.stop(t);
      });

      if (this.ultraSynthEnabled) {
        const mOsc2 = this.ctx.createOscillator();
        if (hatWave && typeof mOsc2.setPeriodicWave === 'function') {
          mOsc2.setPeriodicWave(hatWave);
        } else {
          mOsc2.type = 'square';
        }
        mOsc2.frequency.setValueAtTime(metalBaseFreq * 1.483, playAt);
        const hpMetal2 = this.ctx.createBiquadFilter();
        hpMetal2.type = 'highpass';
        hpMetal2.frequency.setValueAtTime(isRide ? 4700 : 5400, playAt);
        const mGain2 = this.ctx.createGain();
        mGain2.gain.setValueAtTime(0.001, playAt);
        mGain2.gain.linearRampToValueAtTime((isRideBell ? 0.11 : 0.1) * vel, playAt + 0.004);
        mGain2.gain.exponentialRampToValueAtTime(0.001, playAt + dur * 0.94);
        mOsc2.connect(hpMetal2);
        hpMetal2.connect(mGain2);
        disconnects.push(
          this.connectMusicOut(mGain2, Math.max(-1, Math.min(1, pan * -0.7)), Math.max(0.45, echoAmt))
        );
        mOsc2.start(playAt);
        mOsc2.stop(playAt + dur + 0.01);
        stops.push(t => {
          silenceGain(mGain2, t);
          mOsc2.stop(t);
        });
      }

      if (isRideBell) {
        const bellOsc = this.ctx.createOscillator();
        const bellGain = this.ctx.createGain();
        bellOsc.type = 'triangle';
        bellOsc.frequency.setValueAtTime(935, playAt);
        bellGain.gain.setValueAtTime(0.001, playAt);
        bellGain.gain.linearRampToValueAtTime(0.14 * vel, playAt + 0.003);
        bellGain.gain.exponentialRampToValueAtTime(0.001, playAt + 0.28);
        bellOsc.connect(bellGain);
        disconnects.push(this.connectMusicOut(bellGain, pan, Math.max(0.45, echoAmt)));
        bellOsc.start(playAt);
        bellOsc.stop(playAt + 0.29);
        stops.push(t => {
          silenceGain(bellGain, t);
          bellOsc.stop(t);
        });
      }

      if (noiseBuf) {
        const src = this.ctx.createBufferSource();
        src.buffer = noiseBuf;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(isRide ? 5800 : 5000, playAt);
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.001, playAt);
        const airBoost =
          this.snesSynthProfile === 'workstation_128bit'
            ? 1.15
            : this.snesSynthProfile === 'workstation_64bit'
            ? 1.12
            : this.snesSynthProfile === 'workstation_32bit'
            ? 1.08
            : 1.0;
        gain.gain.linearRampToValueAtTime((isRide ? 0.13 : 0.18) * airBoost * vel, playAt + 0.004);
        gain.gain.exponentialRampToValueAtTime(0.001, playAt + dur);
        src.connect(hp);
        hp.connect(gain);
        disconnects.push(this.connectMusicOut(gain, pan, Math.max(0.45, echoAmt)));
        src.start(playAt);
        src.stop(playAt + dur + 0.01);
        stops.push(t => {
          silenceGain(gain, t);
          src.stop(t);
        });
      }

      bindDrumCleanup(
        mOsc,
        playAt + dur + 0.02,
        t => {
          for (const fn of stops) {
            try {
              fn(t);
            } catch {
              // Ignore
            }
          }
        },
        () => {
          for (const d of disconnects) d();
        }
      );
      return;
    }

    // 6. Cowbell & Agogo Twin Metallic Bells (56, 67, 68)
    if (m === 56 || m === 67 || m === 68) {
      const isAgogo = m === 67 || m === 68;
      const o1 = this.ctx.createOscillator();
      const o2 = this.ctx.createOscillator();
      const bp = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      o1.type = isAgogo ? 'triangle' : 'square';
      o2.type = 'square';
      const f1 = m === 67 ? 790 : m === 68 ? 560 : 545;
      const f2 = m === 67 ? 1185 : m === 68 ? 840 : 815;
      o1.frequency.setValueAtTime(f1, playAt);
      o2.frequency.setValueAtTime(f2, playAt);
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(isAgogo ? f1 * 1.45 : 920, playAt);
      bp.Q.setValueAtTime(isAgogo ? 1.8 : 2.2, playAt);
      const dur = isAgogo ? 0.2 : 0.15;
      g.gain.setValueAtTime(0.001, playAt);
      g.gain.linearRampToValueAtTime(0.2 * vel, playAt + 0.003);
      g.gain.exponentialRampToValueAtTime(0.001, playAt + dur);
      o1.connect(bp);
      o2.connect(bp);
      bp.connect(g);
      const disconnectOut = this.connectMusicOut(g, pan, echoAmt);
      o1.start(playAt);
      o2.start(playAt);
      o1.stop(playAt + dur + 0.01);
      o2.stop(playAt + dur + 0.01);
      bindDrumCleanup(
        o1,
        playAt + dur + 0.01,
        t => {
          silenceGain(g, t);
          try {
            o1.stop(t);
          } catch {
            // Ignore
          }
          try {
            o2.stop(t);
          } catch {
            // Ignore
          }
        },
        disconnectOut
      );
      return;
    }

    // 7. Triangle / Chimes / Vibra-slap (58, 80, 81, 84)
    if (m === 58 || m === 80 || m === 81 || m === 84) {
      const isMuted = m === 80;
      const dur = isMuted ? 0.09 : m === 84 ? 0.44 : 0.34;
      const carrier = this.ctx.createOscillator();
      const mod = this.ctx.createOscillator();
      const modGain = this.ctx.createGain();
      const gain = this.ctx.createGain();
      const baseF = m === 58 ? 920 : m === 84 ? 1920 : 1580;
      carrier.type = 'sine';
      mod.type = 'sine';
      carrier.frequency.setValueAtTime(baseF, playAt);
      mod.frequency.setValueAtTime(baseF * 2.41, playAt);
      modGain.gain.setValueAtTime(m === 58 ? 640 : 420, playAt);
      modGain.gain.exponentialRampToValueAtTime(2, playAt + Math.min(dur, 0.18));
      gain.gain.setValueAtTime(0.001, playAt);
      gain.gain.linearRampToValueAtTime(0.18 * vel, playAt + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.001, playAt + dur);
      mod.connect(modGain);
      modGain.connect(carrier.frequency);
      carrier.connect(gain);
      const disconnectOut = this.connectMusicOut(gain, pan, Math.max(0.45, echoAmt));
      carrier.start(playAt);
      mod.start(playAt);
      carrier.stop(playAt + dur + 0.01);
      mod.stop(playAt + dur + 0.01);
      bindDrumCleanup(
        carrier,
        playAt + dur + 0.015,
        t => {
          silenceGain(gain, t);
          try {
            carrier.stop(t);
          } catch {
            // Ignore
          }
          try {
            mod.stop(t);
          } catch {
            // Ignore
          }
        },
        disconnectOut
      );
      return;
    }

    // 8. Guiro / Cuica (73, 74, 78, 79): pitch-swept Latin percussion
    if (m === 73 || m === 74 || m === 78 || m === 79) {
      const isCuica = m === 78 || m === 79;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = isCuica ? 'triangle' : 'sawtooth';
      const dur = m === 74 || m === 79 ? 0.19 : 0.11;
      const startF = isCuica ? (m === 78 ? 520 : 340) : 950;
      const endF = isCuica ? (m === 78 ? 780 : 270) : 1480;
      osc.frequency.setValueAtTime(startF, playAt);
      osc.frequency.exponentialRampToValueAtTime(endF, playAt + dur * 0.85);
      g.gain.setValueAtTime(0.001, playAt);
      g.gain.linearRampToValueAtTime(0.18 * vel, playAt + 0.006);
      g.gain.exponentialRampToValueAtTime(0.001, playAt + dur);
      osc.connect(g);
      const disconnectOut = this.connectMusicOut(g, pan, echoAmt);
      osc.start(playAt);
      osc.stop(playAt + dur + 0.01);
      bindDrumCleanup(
        osc,
        playAt + dur + 0.01,
        t => {
          silenceGain(g, t);
          try {
            osc.stop(t);
          } catch {
            // Ignore
          }
        },
        disconnectOut
      );
      return;
    }

    // 9. Tambourine / Cabasa / Maracas / Shaker (54, 69, 70, 82)
    if ((m === 54 || m === 69 || m === 70 || m === 82) && noiseBuf) {
      const src = this.ctx.createBufferSource();
      src.buffer = noiseBuf;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(7600, playAt);
      const g = this.ctx.createGain();
      const dur = m === 54 ? 0.115 : 0.068;
      g.gain.setValueAtTime(0.001, playAt);
      g.gain.linearRampToValueAtTime(0.145 * vel, playAt + 0.004);
      g.gain.exponentialRampToValueAtTime(0.001, playAt + dur);
      src.connect(hp);
      hp.connect(g);
      const disconnectOut = this.connectMusicOut(g, pan, echoAmt);
      src.start(playAt);
      src.stop(playAt + dur + 0.01);
      bindDrumCleanup(
        src,
        playAt + dur + 0.01,
        t => {
          silenceGain(g, t);
          try {
            src.stop(t);
          } catch {
            // Ignore
          }
        },
        disconnectOut
      );
      return;
    }

    // 10. Bongos, Congas, Timbales, Castanets, Woodblocks & Toms (41..50, 60..87)
    const isLatinHand = m >= 60 && m <= 66;
    const isWood = (m >= 75 && m <= 77) || m === 85;
    const baseFreq = isWood
      ? Math.max(460, Math.min(1250, 520 + (m - 75) * 210))
      : isLatinHand
      ? Math.max(165, Math.min(540, 185 + (m - 60) * 42))
      : Math.max(72, Math.min(340, 85 + (m - 41) * 18));
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const wave = this.snesWavetableBank?.getWave(isWood ? 'snesFlute' : 'snesBass');
    if (wave && typeof osc.setPeriodicWave === 'function') {
      osc.setPeriodicWave(wave);
    } else {
      osc.type = 'triangle';
    }
    const dur = isWood ? 0.078 : isLatinHand ? 0.145 : 0.19;
    osc.frequency.setValueAtTime(baseFreq * (isWood ? 1.12 : 1.58), playAt);
    osc.frequency.exponentialRampToValueAtTime(baseFreq, playAt + dur * 0.72);
    gain.gain.setValueAtTime(0.001, playAt);
    gain.gain.linearRampToValueAtTime(0.25 * vel, playAt + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.001, playAt + dur);
    osc.connect(gain);
    const disconnectOut = this.connectMusicOut(gain, pan, echoAmt);
    osc.start(playAt);
    osc.stop(playAt + dur + 0.01);

    let slapSrc: AudioBufferSourceNode | null = null;
    let slapGain: GainNode | null = null;
    let disconnectSlap: (() => void) | null = null;
    if (this.ultraSynthEnabled && noiseBuf && (isWood || isLatinHand)) {
      slapSrc = this.ctx.createBufferSource();
      slapSrc.buffer = noiseBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(isWood ? 2400 : 1250, playAt);
      bp.Q.setValueAtTime(isWood ? 2.4 : 1.6, playAt);
      slapGain = this.ctx.createGain();
      slapGain.gain.setValueAtTime(0.001, playAt);
      slapGain.gain.linearRampToValueAtTime(0.11 * vel, playAt + 0.002);
      slapGain.gain.exponentialRampToValueAtTime(0.001, playAt + 0.022);
      slapSrc.connect(bp);
      bp.connect(slapGain);
      disconnectSlap = this.connectMusicOut(slapGain, pan, echoAmt);
      slapSrc.start(playAt);
      slapSrc.stop(playAt + 0.026);
    }

    bindDrumCleanup(
      osc,
      playAt + dur + 0.01,
      t => {
        silenceGain(gain, t);
        if (slapGain) silenceGain(slapGain, t);
        try {
          osc.stop(t);
        } catch {
          // Ignore
        }
        if (slapSrc) {
          try {
            slapSrc.stop(t);
          } catch {
            // Ignore
          }
        }
      },
      () => {
        disconnectOut();
        disconnectSlap?.();
      }
    );
  }

  private triggerMidiMelodicVoice(playAt: number, note: MidiBgmNote) {
    if (!this.ctx || !this.getMusicTargetNode()) return;
    const preset = classifySnesInstrument(note.p, note.r);
    const spec = getSnesInstrumentSpec(preset);
    const endBend = note.bendEnd ?? note.bend ?? 0;
    const baseBend =
      note.bendEnd !== undefined && note.bend !== undefined && Math.abs(note.bendEnd - note.bend) < 0.05
        ? 0
        : note.bend ?? 0;
    const startPitchMidi = note.m + baseBend + (note.glideFrom ?? 0);
    const targetPitchMidi = note.m + baseBend;
    const endPitchMidi = note.m + endBend;
    const freq = midiNoteToFreq(targetPitchMidi);
    const startFreq = midiNoteToFreq(startPitchMidi);
    const endFreq = midiNoteToFreq(endPitchMidi);
    const dur = Math.max(0.045, Math.min(4.8, note.d));
    const vel = Math.max(0.15, Math.min(1, note.v));
    const defaultPan = note.r === 1 ? 0 : note.r === 0 ? 0.06 : note.m % 2 === 0 ? -0.34 : 0.34;
    const pan = note.pan ?? defaultPan;

    if (this.isDigitalAudioUltraHdEnabled()) {
      const family = mapPresetToDigitalFamily(preset, note.r);
      const digitalOnly = this.digitalAudioMode === 'digital_only';
      const firedDigital = this.triggerDigitalSampleLayer(
        playAt,
        dur,
        targetPitchMidi,
        vel,
        pan,
        note.echo ?? spec.echoSend,
        note.chorus ?? spec.chorusSend ?? 0,
        family,
        digitalOnly
      );
      if (digitalOnly && firedDigital) {
        return;
      }
    }

    const isWorkstation128Bit = this.snesSynthProfile === 'workstation_128bit';
    const isWorkstation64Bit = this.snesSynthProfile === 'workstation_64bit';
    const isWorkstation32Bit = this.snesSynthProfile === 'workstation_32bit';
    const isHighResWorkstation = isWorkstation128Bit || isWorkstation64Bit || isWorkstation32Bit;
    const isArcadeFm = this.snesSynthProfile === 'arcade_fm';
    const isSymphonic = this.snesSynthProfile === 'symphonic_ultra';
    const isSnesClassic = this.snesSynthProfile === 'snes_classic';

    const rawEcho = note.echo ?? spec.echoSend;
    const echoAmt = Math.max(
      0,
      Math.min(
        1,
        isArcadeFm
          ? rawEcho * 0.78
          : isSymphonic
          ? rawEcho + 0.14
          : isWorkstation128Bit
          ? rawEcho * 1.1
          : isWorkstation64Bit
          ? rawEcho * 1.08
          : isWorkstation32Bit
          ? rawEcho * 1.06
          : rawEcho
      )
    );
    const rawChorus = note.chorus ?? spec.chorusSend ?? 0;
    const chorusAmt = this.ultraSynthEnabled
      ? Math.max(
          0,
          Math.min(
            1,
            isSymphonic
              ? Math.max(rawChorus, 0.38) + 0.14
              : isWorkstation128Bit
              ? Math.max(rawChorus, 0.3)
              : isWorkstation64Bit
              ? Math.max(rawChorus, 0.26)
              : isWorkstation32Bit
              ? Math.max(rawChorus, 0.22)
              : isArcadeFm
              ? rawChorus * 0.65
              : rawChorus
          )
        )
      : 0;

    const voiceGain = this.ctx.createGain();
    let voiceDest: AudioNode = voiceGain;

    // Optional tremolo / Leslie rotary amplitude modulation stage
    if (
      this.ultraSynthEnabled &&
      spec.tremoloRateHz &&
      spec.tremoloDepth &&
      dur >= 0.15 &&
      typeof this.ctx.createOscillator === 'function'
    ) {
      try {
        const tremGain = this.ctx.createGain();
        tremGain.gain.setValueAtTime(1 - spec.tremoloDepth * 0.45, playAt);
        tremGain.connect(voiceDest);
        voiceDest = tremGain;

        const tremLfo = this.ctx.createOscillator();
        const tremLfoGain = this.ctx.createGain();
        tremLfo.type = 'sine';
        tremLfo.frequency.setValueAtTime(spec.tremoloRateHz, playAt);
        tremLfoGain.gain.setValueAtTime(spec.tremoloDepth * 0.45, playAt);
        tremLfo.connect(tremLfoGain);
        tremLfoGain.connect(tremGain.gain);
        const stopAtTrem = playAt + dur + spec.releaseSec + 0.01;
        tremLfo.start(playAt);
        tremLfo.stop(stopAtTrem);
      } catch {
        // Ignore tremolo fallback in minimal mocks
      }
    }

    // Optional rock overdrive stage before resonant LP filter (SNES electric lead / dist guitar / acid bass)
    if (
      (spec.overdrive || (isArcadeFm && note.r === 0 && vel > 0.85)) &&
      this.snesOverdriveCurve &&
      typeof this.ctx.createWaveShaper === 'function'
    ) {
      try {
        const shaper = this.ctx.createWaveShaper();
        shaper.curve = this.snesOverdriveCurve;
        shaper.connect(voiceDest);
        voiceDest = shaper;
      } catch {
        // Fallback without overdrive
      }
    }

    // Optional vocal/brass/sax formant resonance peak when Ultra Synth is active
    if (this.ultraSynthEnabled && spec.formantHz && typeof this.ctx.createBiquadFilter === 'function') {
      try {
        const formant = this.ctx.createBiquadFilter();
        formant.type = 'peaking';
        formant.frequency.setValueAtTime(spec.formantHz, playAt);
        formant.Q.setValueAtTime(1.8, playAt);
        formant.gain.setValueAtTime(isSymphonic ? 4.8 : 4.2, playAt);
        formant.connect(voiceDest);
        voiceDest = formant;
      } catch {
        // Ignore formant filter errors
      }
    }

    // Optional acoustic body resonance & Full HD air brilliance stages (128-bit / Full HD instruments)
    if (
      this.ultraSynthEnabled &&
      (isWorkstation128Bit || isWorkstation64Bit) &&
      typeof this.ctx.createBiquadFilter === 'function'
    ) {
      if (spec.bodyResonanceHz && spec.bodyResonanceGainDb) {
        try {
          const bodyEq = this.ctx.createBiquadFilter();
          bodyEq.type = 'peaking';
          bodyEq.frequency.setValueAtTime(spec.bodyResonanceHz, playAt);
          bodyEq.Q.setValueAtTime(1.4, playAt);
          bodyEq.gain.setValueAtTime(spec.bodyResonanceGainDb * (isWorkstation128Bit ? 1.08 : 0.9), playAt);
          bodyEq.connect(voiceDest);
          voiceDest = bodyEq;
        } catch {
          // Ignore body resonance fallback
        }
      }
      if (spec.airSparkleDb && isWorkstation128Bit) {
        try {
          const sparkleEq = this.ctx.createBiquadFilter();
          sparkleEq.type = 'highshelf';
          sparkleEq.frequency.setValueAtTime(8400, playAt);
          sparkleEq.gain.setValueAtTime(spec.airSparkleDb, playAt);
          sparkleEq.connect(voiceDest);
          voiceDest = sparkleEq;
        } catch {
          // Ignore air sparkle fallback
        }
      }
    }

    if (typeof this.ctx.createBiquadFilter === 'function') {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      const profileBright = isSnesClassic
        ? 0.88
        : isWorkstation128Bit
        ? 1.28
        : isWorkstation64Bit
        ? 1.22
        : isWorkstation32Bit
        ? 1.18
        : isArcadeFm
        ? 1.15
        : isSymphonic
        ? 1.12
        : 1.08;
      // 128-bit quad-precision velocity-reactive harmonic excitement opens upper partials on dynamic accents
      const velocityExcite = isWorkstation128Bit
        ? Math.min(1.48, 0.96 + vel * 0.38)
        : isWorkstation64Bit
        ? Math.min(1.42, 0.94 + vel * 0.36)
        : isWorkstation32Bit
        ? Math.min(1.38, 0.92 + vel * 0.34)
        : 1.0;
      const sampleRate =
        typeof this.ctx.sampleRate === 'number' && Number.isFinite(this.ctx.sampleRate) && this.ctx.sampleRate > 0
          ? this.ctx.sampleRate
          : 44100;
      const nyquistSafeMax = Math.max(18000, sampleRate * 0.495);
      const filterCeilingHz = Math.min(
        nyquistSafeMax,
        isWorkstation128Bit
          ? 23500
          : isWorkstation64Bit
          ? 21500
          : isWorkstation32Bit
          ? 19500
          : 16500
      );
      const brightFactor = (note.bright ? Math.pow(2, note.bright * 0.85) : 1) * profileBright * velocityExcite;
      const endBrightFactor =
        note.brightEnd !== undefined
          ? Math.pow(2, note.brightEnd * 0.85) * profileBright * velocityExcite
          : brightFactor;
      const peakCutoff = Math.max(
        spec.filterMinHz,
        Math.min(filterCeilingHz, spec.filterMaxHz * brightFactor, freq * spec.filterMult * (0.58 + 0.62 * vel) * brightFactor)
      );
      const decayCutoff = Math.max(
        spec.filterMinHz,
        Math.min(filterCeilingHz, peakCutoff * spec.filterDecayMult * (endBrightFactor / Math.max(0.2, brightFactor)))
      );

      if (
        spec.preset === 'brass_section' ||
        spec.preset === 'trumpet_horn' ||
        spec.preset === 'trombone_slide' ||
        spec.preset === 'french_horn' ||
        spec.preset === 'synth_brass' ||
        spec.preset === 'tuba_low_brass'
      ) {
        filter.frequency.setValueAtTime(Math.min(filterCeilingHz, Math.max(220, freq * 1.35)), playAt);
        filter.frequency.linearRampToValueAtTime(peakCutoff, playAt + Math.min(0.068, dur * 0.42));
        filter.frequency.exponentialRampToValueAtTime(Math.min(filterCeilingHz, Math.max(280, decayCutoff)), playAt + dur);
      } else {
        filter.frequency.setValueAtTime(peakCutoff, playAt);
        filter.frequency.exponentialRampToValueAtTime(
          Math.min(filterCeilingHz, Math.max(80, decayCutoff)),
          playAt + (note.brightEnd !== undefined ? dur : Math.min(0.48, dur))
        );
      }
      filter.Q.setValueAtTime(spec.filterQ, playAt);
      filter.connect(voiceDest);
      voiceDest = filter;
    }

    const attackScale = isArcadeFm ? 0.72 : isSymphonic && spec.attackSec >= 0.025 ? 1.18 : 1;
    const attackSec = Math.max(0.002, Math.min(spec.attackSec * attackScale, dur * 0.42));
    const peakGain = Math.max(0.018, spec.baseAmp * vel);
    const sustainGain = Math.max(0.008, peakGain * spec.sustainLevel);
    const decayEnd = Math.min(playAt + dur, playAt + attackSec + spec.decaySec);
    const releaseStart = Math.max(playAt + attackSec + 0.005, playAt + dur * 0.86);
    const stopAt = playAt + dur + spec.releaseSec;

    voiceGain.gain.setValueAtTime(0.001, playAt);
    voiceGain.gain.linearRampToValueAtTime(peakGain, playAt + attackSec);
    if (spec.sustainLevel < 0.72) {
      voiceGain.gain.exponentialRampToValueAtTime(sustainGain, decayEnd);
      if (releaseStart > decayEnd + 0.01) {
        voiceGain.gain.setValueAtTime(sustainGain, releaseStart);
      }
    } else {
      voiceGain.gain.setValueAtTime(peakGain * 0.9, releaseStart);
    }
    voiceGain.gain.exponentialRampToValueAtTime(0.001, stopAt);

    const extraDisconnects: Array<() => void> = [];
    const disconnectOut = this.connectMusicOut(voiceGain, pan, echoAmt, chorusAmt);

    const stoppableNodes: Array<{ stop: (when?: number) => void }> = [];
    const mainOscs: OscillatorNode[] = [];

    const spawnWavetableOsc = (
      waveId: Parameters<SnesWavetableBank['getWave']>[0],
      freqMult: number,
      detuneCents: number,
      mixGainVal: number,
      applyScoop = true,
      wingPan?: number
    ) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const wave = this.snesWavetableBank?.getWave(waveId);
      if (wave && typeof osc.setPeriodicWave === 'function') {
        osc.setPeriodicWave(wave);
      } else {
        osc.type = 'triangle';
      }
      const targetF = freq * freqMult;
      const initialF = startFreq * freqMult;
      const finalF = endFreq * freqMult;
      if (note.glideFrom && note.glideSec) {
        osc.frequency.setValueAtTime(initialF, playAt);
        osc.frequency.exponentialRampToValueAtTime(
          Math.max(20, targetF),
          playAt + Math.min(dur, note.glideSec)
        );
      } else if (spec.pitchDropRatio && spec.pitchDropSec) {
        osc.frequency.setValueAtTime(targetF * spec.pitchDropRatio, playAt);
        osc.frequency.exponentialRampToValueAtTime(
          Math.max(20, targetF),
          playAt + Math.min(dur, spec.pitchDropSec)
        );
      } else {
        osc.frequency.setValueAtTime(targetF, playAt);
      }
      if (note.bendEnd !== undefined && Math.abs(endBend - baseBend) >= 0.08 && dur >= 0.06) {
        const bendStartAt = playAt + Math.min(dur * 0.4, note.glideSec ?? 0);
        osc.frequency.setValueAtTime(Math.max(20, targetF), bendStartAt);
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, finalF), playAt + dur);
      }

      if (osc.detune) {
        if (applyScoop && spec.pitchScoopCents && Math.abs(spec.pitchScoopCents) > 0 && dur >= 0.06) {
          osc.detune.setValueAtTime(detuneCents + spec.pitchScoopCents, playAt);
          osc.detune.linearRampToValueAtTime(detuneCents, playAt + Math.min(0.055, dur * 0.45));
        } else if (detuneCents !== 0) {
          osc.detune.setValueAtTime(detuneCents, playAt);
        }
      }

      if (
        wingPan !== undefined &&
        Math.abs(wingPan - pan) >= 0.08 &&
        typeof this.ctx.createStereoPanner === 'function'
      ) {
        try {
          const wingEnv = this.ctx.createGain();
          const wPeak = Math.max(0.008, peakGain * mixGainVal);
          wingEnv.gain.setValueAtTime(0.001, playAt);
          wingEnv.gain.linearRampToValueAtTime(wPeak, playAt + attackSec);
          wingEnv.gain.exponentialRampToValueAtTime(0.001, stopAt);
          osc.connect(wingEnv);
          extraDisconnects.push(this.connectMusicOut(wingEnv, wingPan, echoAmt * 0.9, chorusAmt));
        } catch {
          const subGain = this.ctx.createGain();
          subGain.gain.setValueAtTime(mixGainVal, playAt);
          osc.connect(subGain);
          subGain.connect(voiceDest);
        }
      } else if (mixGainVal < 0.99) {
        const subGain = this.ctx.createGain();
        subGain.gain.setValueAtTime(mixGainVal, playAt);
        osc.connect(subGain);
        subGain.connect(voiceDest);
      } else {
        osc.connect(voiceDest);
      }
      osc.start(playAt);
      osc.stop(stopAt + 0.008);
      stoppableNodes.push(osc);
      mainOscs.push(osc);
    };

    // Primary BRR-inspired wavetable oscillator + optional chorus/octave sub oscillator + 4-voice 128-bit Full HD stereo unison & air sparkle
    const widthSpread =
      (spec.stereoWidth ?? 0) *
      (isSymphonic
        ? 0.58
        : isWorkstation128Bit
        ? 0.62
        : isWorkstation64Bit
        ? 0.56
        : isWorkstation32Bit
        ? 0.52
        : 0.42);
    const wingWidthThreshold = isHighResWorkstation ? 0.28 : 0.35;
    const wingMinDur = isHighResWorkstation ? 0.1 : 0.12;
    if (spec.detuneCents > 0 && spec.subWaveId && spec.subMix > 0) {
      spawnWavetableOsc(spec.waveId, 1, -spec.detuneCents, 0.85, true);
      spawnWavetableOsc(spec.subWaveId, spec.subOctaveMult, spec.detuneCents, spec.subMix, true);
      if (this.ultraSynthEnabled && (spec.stereoWidth ?? 0) >= wingWidthThreshold && dur >= wingMinDur) {
        const leftPan = Math.max(-0.92, pan - widthSpread);
        const rightPan = Math.min(0.92, pan + widthSpread);
        const wingMix = isWorkstation128Bit ? 0.31 : isWorkstation64Bit ? 0.29 : isWorkstation32Bit ? 0.27 : 0.24;
        spawnWavetableOsc(spec.waveId, 1, -spec.detuneCents * 0.65, wingMix, false, leftPan);
        spawnWavetableOsc(spec.waveId, 1, spec.detuneCents * 0.65, wingMix, false, rightPan);
      }
    } else {
      spawnWavetableOsc(spec.waveId, 1, 0, 1.0, true);
      if (spec.subWaveId && spec.subMix > 0) {
        spawnWavetableOsc(spec.subWaveId, spec.subOctaveMult, spec.detuneCents, spec.subMix, true);
      }
      if (
        isHighResWorkstation &&
        this.ultraSynthEnabled &&
        (spec.stereoWidth ?? 0) >= 0.34 &&
        dur >= 0.12
      ) {
        const leftPan = Math.max(-0.92, pan - widthSpread);
        const rightPan = Math.min(0.92, pan + widthSpread);
        const wingMixSingle = isWorkstation128Bit ? 0.28 : isWorkstation64Bit ? 0.26 : 0.24;
        spawnWavetableOsc(spec.waveId, 1, -7, wingMixSingle, false, leftPan);
        spawnWavetableOsc(spec.waveId, 1, 7, wingMixSingle, false, rightPan);
      }
    }

    // 128-Bit & 64-Bit Full HD airy upper-octave harmonic sheen for lush leads, pads, strings, and concert keys
    if (
      (isWorkstation128Bit || isWorkstation64Bit) &&
      this.ultraSynthEnabled &&
      note.r !== 1 &&
      ((spec.stereoWidth ?? 0) >= (isWorkstation128Bit ? 0.36 : 0.42) || (spec.sympatheticOvertones ?? 0) > 0) &&
      dur >= 0.12 &&
      freq <= 1400
    ) {
      const sheenGain = isWorkstation128Bit ? Math.max(0.11, (spec.sympatheticOvertones ?? 0) * 0.48) : 0.09;
      spawnWavetableOsc(spec.waveId, 2, 4, Math.min(0.18, sheenGain), false);
    }

    // Lush fifth / shimmering harmonic voice for accordion, pads, crystal celesta, supersaws, and folk reeds
    if (this.ultraSynthEnabled && spec.harmonicFifthMix && spec.harmonicFifthMix > 0 && dur >= 0.07) {
      spawnWavetableOsc(spec.waveId, 1.4983, -3, Math.min(0.42, spec.harmonicFifthMix * 0.52), false);
    }

    // Sub-harmonic foundational weight for basses, grand pianos, brass, and orchestra hits
    if (this.ultraSynthEnabled && spec.subWeight && spec.subWeight > 0 && freq >= 65) {
      const subOsc = this.ctx.createOscillator();
      const subGain = this.ctx.createGain();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(freq * 0.5, playAt);
      const subBoost = isWorkstation128Bit ? 1.15 : isWorkstation64Bit ? 1.12 : isWorkstation32Bit ? 1.08 : 1.0;
      subGain.gain.setValueAtTime(Math.min(0.55, spec.subWeight * subBoost), playAt);
      subOsc.connect(subGain);
      subGain.connect(voiceDest);
      subOsc.start(playAt);
      subOsc.stop(stopAt + 0.008);
      stoppableNodes.push(subOsc);
    }

    // Optional 2-operator + 3-operator FM shimmer synthesis (Electric Piano, Bells, Fantasia, Steel Drums, Arcade FM)
    if (spec.fmRatio && spec.fmIndexHz && mainOscs[0]) {
      const fmScale = isArcadeFm
        ? 1.38
        : isWorkstation128Bit
        ? 1.22
        : isWorkstation64Bit
        ? 1.18
        : isWorkstation32Bit
        ? 1.12
        : 1.0;
      const modOsc = this.ctx.createOscillator();
      const modGain = this.ctx.createGain();
      modOsc.type = 'sine';
      modOsc.frequency.setValueAtTime(freq * spec.fmRatio, playAt);
      const fmPeak = Math.min(3400, spec.fmIndexHz * vel * fmScale);
      modGain.gain.setValueAtTime(fmPeak, playAt);
      modGain.gain.exponentialRampToValueAtTime(0.5, playAt + Math.min(dur, spec.fmDecaySec || 0.14));
      modOsc.connect(modGain);
      modGain.connect(mainOscs[0].frequency);
      modOsc.start(playAt);
      modOsc.stop(stopAt + 0.008);
      stoppableNodes.push(modOsc);

      if (this.ultraSynthEnabled && spec.fmShimmerRatio && spec.fmShimmerIndexHz) {
        const shimOsc = this.ctx.createOscillator();
        const shimGain = this.ctx.createGain();
        shimOsc.type = 'sine';
        shimOsc.frequency.setValueAtTime(freq * spec.fmShimmerRatio, playAt);
        shimGain.gain.setValueAtTime(Math.min(2200, spec.fmShimmerIndexHz * vel * fmScale), playAt);
        shimGain.gain.exponentialRampToValueAtTime(0.5, playAt + Math.min(dur, (spec.fmDecaySec || 0.14) * 0.65));
        shimOsc.connect(shimGain);
        shimGain.connect(modOsc.frequency);
        shimOsc.start(playAt);
        shimOsc.stop(stopAt + 0.008);
        stoppableNodes.push(shimOsc);
      }
    }

    // Optional air chiff / mallet noise transient (Flutes, Sax, Timpani, Orchestra Hit)
    if (spec.breathNoiseAmp && spec.breathNoiseAmp > 0) {
      const noiseBuf = this.getOrCreateNoiseBuffer();
      if (noiseBuf) {
        const nSrc = this.ctx.createBufferSource();
        nSrc.buffer = noiseBuf;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(Math.min(5500, Math.max(900, freq * 2.4)), playAt);
        bp.Q.setValueAtTime(1.8, playAt);
        const nGain = this.ctx.createGain();
        nGain.gain.setValueAtTime(0.001, playAt);
        nGain.gain.linearRampToValueAtTime(spec.breathNoiseAmp * vel, playAt + 0.005);
        nGain.gain.exponentialRampToValueAtTime(0.001, playAt + Math.min(0.075, dur * 0.5));
        nSrc.connect(bp);
        bp.connect(nGain);
        nGain.connect(voiceGain);
        nSrc.start(playAt);
        nSrc.stop(playAt + 0.085);
        stoppableNodes.push(nSrc);
      }
    }

    // Crisp hammer/pick/mallet transient click (Marimba, Honky-Tonk, Plucked Strings, Upright Bass, Taiko)
    if (spec.attackClickAmp && spec.attackClickAmp > 0) {
      const noiseBuf = this.getOrCreateNoiseBuffer();
      if (noiseBuf) {
        const cSrc = this.ctx.createBufferSource();
        cSrc.buffer = noiseBuf;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(spec.attackClickHz ?? Math.min(4800, Math.max(1200, freq * 3)), playAt);
        bp.Q.setValueAtTime(1.4, playAt);
        const cGain = this.ctx.createGain();
        cGain.gain.setValueAtTime(0.001, playAt);
        cGain.gain.linearRampToValueAtTime(spec.attackClickAmp * vel, playAt + 0.002);
        cGain.gain.exponentialRampToValueAtTime(0.001, playAt + 0.022);
        cSrc.connect(bp);
        bp.connect(cGain);
        cGain.connect(voiceGain);
        cSrc.start(playAt);
        cSrc.stop(playAt + 0.028);
        stoppableNodes.push(cSrc);
      }
    }

    // Delayed LFO Vibrato (organic SNES expression + MIDI CC 1 Modulation Wheel + CC1 swells)
    const startModDepth = spec.vibratoDepthCents + (note.mod ?? 0) * 28;
    const endModDepth =
      note.modEnd !== undefined ? spec.vibratoDepthCents + note.modEnd * 28 : startModDepth;
    const vibStart = playAt + (note.mod && note.mod >= 0.15 ? 0.015 : spec.vibratoDelaySec);
    if ((startModDepth > 1 || endModDepth > 1) && dur > 0.14 && vibStart < playAt + dur) {
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(spec.vibratoRateHz, playAt);
      lfoGain.gain.setValueAtTime(0.01, playAt);
      lfoGain.gain.setValueAtTime(0.01, vibStart);
      lfoGain.gain.linearRampToValueAtTime(startModDepth, Math.min(playAt + dur, vibStart + 0.08));
      if (Math.abs(endModDepth - startModDepth) >= 2) {
        lfoGain.gain.linearRampToValueAtTime(endModDepth, playAt + dur);
      }
      lfo.connect(lfoGain);
      for (const osc of mainOscs) {
        if (osc.detune) {
          lfoGain.connect(osc.detune);
        }
      }
      lfo.start(playAt);
      lfo.stop(stopAt + 0.008);
      stoppableNodes.push(lfo);
    }

    const cleanupAllOuts = () => {
      disconnectOut();
      for (const d of extraDisconnects) d();
    };

    const entry = this.registerActiveMusicVoice(
      stopAt + 0.008,
      t => {
        try {
          voiceGain.gain.cancelScheduledValues(0);
          voiceGain.gain.setValueAtTime(0.0001, t);
        } catch {
          // Ignore AudioParam timing errors
        }
        const safeStop = Math.max(playAt + 0.002, t + 0.014);
        for (const node of stoppableNodes) {
          try {
            node.stop(safeStop);
          } catch {
            // Ignore already-stopped oscillators
          }
        }
        if (typeof window !== 'undefined' && typeof window.setTimeout === 'function') {
          window.setTimeout(cleanupAllOuts, 35);
        } else {
          cleanupAllOuts();
        }
      },
      note.r
    );
    if (mainOscs[0] && 'onended' in mainOscs[0]) {
      mainOscs[0].onended = () => {
        if (entry) this.activeMusicVoices.delete(entry);
        cleanupAllOuts();
      };
    }
  }

  private startCustomMidiScheduler() {
    if (
      this.commercialSuspended ||
      this.musicPaused ||
      !(this.musicEnabled || this.soundTestBypassMusicDisable) ||
      !this.ctx ||
      !this.musicGain ||
      !this.activeCustomMidi ||
      this.activeCustomMidi.notes.length === 0
    ) {
      return;
    }
    if (this.ctx.state !== 'running') {
      this.resume();
      return;
    }

    this.stopMusicSequence();
    this.customMidiStartTime = this.ctx.currentTime + 0.04;
    this.customMidiLoopNum = 0;
    this.customMidiNextIdx = 0;

    const scheduleSlice = () => {
      if (
        this.commercialSuspended ||
        this.musicPaused ||
        !(this.musicEnabled || this.soundTestBypassMusicDisable) ||
        !this.ctx ||
        !this.musicGain ||
        this.currentTrack === 'none' ||
        !this.activeCustomMidi ||
        this.activeCustomMidi.notes.length === 0
      ) {
        this.stopMusicSequence();
        return;
      }
      if (this.ctx.state !== 'running') return;

      const bgm = this.activeCustomMidi;
      const loopDur = Math.max(0.5, bgm.durationSec);
      const now = this.ctx.currentTime;
      const horizon = now + 0.26;

      let scheduled = 0;
      while (scheduled < 48) {
        const note = bgm.notes[this.customMidiNextIdx];
        const when = this.customMidiStartTime + this.customMidiLoopNum * loopDur + note.t;
        if (when > horizon) break;

        if (when >= now - 0.03) {
          const playAt = Math.max(now, when);
          if (note.r === 3) {
            this.triggerMidiDrumHit(playAt, note);
          } else {
            this.triggerMidiMelodicVoice(playAt, note);
          }
          scheduled++;
        }

        this.customMidiNextIdx++;
        if (this.customMidiNextIdx >= bgm.notes.length) {
          this.customMidiNextIdx = 0;
          this.customMidiLoopNum++;
        }
      }
    };

    scheduleSlice();
    this.customMidiTimer = window.setInterval(scheduleSlice, 60);
  }

  private initOverworldMusic() {
    // Iconic Super Mario Bros Overworld Main Melody
    const E = 0.13; // eighth note duration
    const Q = 0.26; // quarter note
    const H = 0.52; // half note

    // Lead melody pattern
    this.currentScore = [
      // Intro riff
      [N.E5, E], [N.E5, E], [N.REST, E], [N.E5, E], [N.REST, E], [N.C5, E], [N.E5, Q],
      [N.G5, Q], [N.REST, Q], [N.G4, Q], [N.REST, Q],

      // Section A
      [N.C5, Q], [N.REST, E], [N.G4, E], [N.REST, E], [N.E4, Q],
      [N.REST, E], [N.A4, E], [N.B4, E], [N.As4, E], [N.A4, E],
      [N.G4, E], [N.E5, E], [N.G5, E], [N.A5, Q], [N.F5, E], [N.G5, E],
      [N.REST, E], [N.E5, E], [N.C5, E], [N.D5, E], [N.B4, Q],

      // Repeat Section A
      [N.C5, Q], [N.REST, E], [N.G4, E], [N.REST, E], [N.E4, Q],
      [N.REST, E], [N.A4, E], [N.B4, E], [N.As4, E], [N.A4, E],
      [N.G4, E], [N.E5, E], [N.G5, E], [N.A5, Q], [N.F5, E], [N.G5, E],
      [N.REST, E], [N.E5, E], [N.C5, E], [N.D5, E], [N.B4, Q],

      // Section B (Castle approach bridge)
      [N.REST, Q], [N.G5, E], [N.Fs5, E], [N.F5, E], [N.Ds5, E], [N.E5, E],
      [N.REST, E], [N.Gs4, E], [N.A4, E], [N.C5, E], [N.REST, E], [N.A4, E], [N.C5, E], [N.D5, E],
      [N.REST, Q], [N.G5, E], [N.Fs5, E], [N.F5, E], [N.Ds5, E], [N.E5, E],
      [N.C6, E], [N.REST, E], [N.C6, E], [N.C6, Q],
    ];

    // Bassline pattern (triangle wave)
    this.currentBass = [
      [N.D3, E], [N.D3, E], [N.REST, E], [N.D3, E], [N.REST, E], [N.D3, E], [N.D3, Q],
      [N.G3, Q], [N.REST, Q], [N.G2, Q], [N.REST, Q],

      [N.G3, E], [N.C4, E], [N.E3, E], [N.G3, E], [N.C3, E],
      [N.F3, E], [N.C4, E], [N.F3, E], [N.C4, E],
      [N.C3, E], [N.G3, E], [N.C4, E], [N.F3, E], [N.C4, E],
      [N.G3, E], [N.D4, E], [N.G3, E], [N.B3, E],

      [N.G3, E], [N.C4, E], [N.E3, E], [N.G3, E], [N.C3, E],
      [N.F3, E], [N.C4, E], [N.F3, E], [N.C4, E],
      [N.C3, E], [N.G3, E], [N.C4, E], [N.F3, E], [N.C4, E],
      [N.G3, E], [N.D4, E], [N.G3, E], [N.B3, E],

      [N.C3, E], [N.G3, E], [N.C4, E], [N.G3, E],
      [N.F3, E], [N.C4, E], [N.F3, E], [N.C4, E],
      [N.C3, E], [N.G3, E], [N.C4, E], [N.G3, E],
      [N.G3, E], [N.G3, E], [N.G3, E], [N.G3, Q],
    ];

    this.musicStep = 0;
    this.playNextMusicSlice();
  }

  private initUndergroundMusic() {
    const E = 0.14;
    this.currentScore = [
      [N.C4, E], [N.C5, E], [N.A3, E], [N.A4, E], [N.As3, E], [N.As4, E], [N.REST, E * 4],
      [N.C4, E], [N.C5, E], [N.A3, E], [N.A4, E], [N.As3, E], [N.As4, E], [N.REST, E * 4],
      [N.F3, E], [N.F4, E], [N.D3, E], [N.D4, E], [N.Ds3, E], [N.Ds4, E], [N.REST, E * 4],
      [N.F3, E], [N.F4, E], [N.D3, E], [N.D4, E], [N.Ds3, E], [N.Ds4, E], [N.REST, E * 4],
    ];
    this.currentBass = this.currentScore;
    this.musicStep = 0;
    this.playNextMusicSlice();
  }

  private initUnderwaterMusic() {
    // Classic 3/4 underwater waltz feel
    const E = 0.18;
    const Q = 0.36;
    const H = 0.72;

    this.currentScore = [
      // Phrase 1
      [N.D4, E], [N.E4, E], [N.Fs4, E], [N.G4, E], [N.A4, E], [N.As4, E],
      [N.B4, Q], [N.B4, E], [N.B4, Q], [N.G4, E],
      [N.E5, H], [N.D5, Q],
      [N.C5, Q], [N.A4, E], [N.F4, Q], [N.D4, E],
      [N.B4, H], [N.REST, Q],

      // Phrase 2
      [N.B4, Q], [N.B4, E], [N.B4, Q], [N.G4, E],
      [N.F5, H], [N.E5, Q],
      [N.D5, Q], [N.B4, E], [N.G4, Q], [N.E4, E],
      [N.A4, H], [N.REST, Q],

      // Phrase 3 (lift)
      [N.D5, E], [N.E5, E], [N.F5, E], [N.G5, Q], [N.E5, E],
      [N.C5, Q], [N.A4, E], [N.G4, Q], [N.E4, E],
      [N.C5, H], [N.B4, Q],
      [N.G4, H], [N.REST, Q],
    ];

    this.currentBass = [
      // 3/4 waltz bass accompaniment
      [N.G3, E], [N.REST, E], [N.D3, E], [N.G3, E], [N.REST, E], [N.D3, E],
      [N.G3, Q], [N.D4, E], [N.G3, Q], [N.D4, E],
      [N.C3, H], [N.G3, Q],
      [N.F3, Q], [N.C4, E], [N.D3, Q], [N.A3, E],
      [N.G3, H], [N.D3, Q],

      [N.G3, Q], [N.D4, E], [N.G3, Q], [N.B3, E],
      [N.D3, H], [N.A3, Q],
      [N.G3, Q], [N.D4, E], [N.E3, Q], [N.B3, E],
      [N.D3, H], [N.A3, Q],

      [N.F3, E], [N.G3, E], [N.A3, E], [N.C4, Q], [N.G3, E],
      [N.F3, Q], [N.C4, E], [N.E3, Q], [N.C4, E],
      [N.D3, H], [N.G3, Q],
      [N.C3, H], [N.G3, Q],
    ];

    this.musicStep = 0;
    this.playNextMusicSlice();
  }

  private initCastleMusic() {
    // Tense, driving 8-bit Castle theme
    const S = 0.095;
    this.currentScore = [
      [N.D4, S], [N.G4, S], [N.Fs4, S], [N.G4, S], [N.Gs4, S], [N.G4, S], [N.Fs4, S], [N.G4, S],
      [N.D4, S], [N.G4, S], [N.Fs4, S], [N.G4, S], [N.As4, S], [N.A4, S], [N.Gs4, S], [N.G4, S],
      [N.Cs4, S], [N.Fs4, S], [N.F4, S], [N.Fs4, S], [N.G4, S], [N.Fs4, S], [N.F4, S], [N.Fs4, S],
      [N.Cs4, S], [N.Fs4, S], [N.F4, S], [N.Fs4, S], [N.A4, S], [N.Gs4, S], [N.G4, S], [N.Fs4, S],
      [N.E4, S], [N.A4, S], [N.Gs4, S], [N.A4, S], [N.B4, S], [N.A4, S], [N.Gs4, S], [N.A4, S],
      [N.F4, S], [N.As4, S], [N.A4, S], [N.As4, S], [N.C5, S], [N.B4, S], [N.As4, S], [N.A4, S],
    ];
    this.currentBass = [
      [N.G3, S], [N.REST, S], [N.G3, S], [N.D3, S], [N.G3, S], [N.REST, S], [N.G3, S], [N.D3, S],
      [N.G3, S], [N.REST, S], [N.G3, S], [N.D3, S], [N.As3, S], [N.A3, S], [N.Gs3, S], [N.G3, S],
      [N.Fs3, S], [N.REST, S], [N.Fs3, S], [N.Cs4, S], [N.Fs3, S], [N.REST, S], [N.Fs3, S], [N.Cs4, S],
      [N.Fs3, S], [N.REST, S], [N.Fs3, S], [N.Cs4, S], [N.A3, S], [N.Gs3, S], [N.G3, S], [N.Fs3, S],
      [N.A3, S], [N.REST, S], [N.A3, S], [N.E3, S], [N.A3, S], [N.REST, S], [N.A3, S], [N.E3, S],
      [N.As3, S], [N.REST, S], [N.As3, S], [N.F3, S], [N.C4, S], [N.B3, S], [N.As3, S], [N.A3, S],
    ];
    this.musicStep = 0;
    this.playNextMusicSlice();
  }

  private initGhostHouseMusic() {
    // Mysterious, eerie minor-key haunted mansion waltz
    const E = 0.16;
    const Q = 0.32;
    const H = 0.64;

    this.currentScore = [
      // Creepy descending minor arpeggio phrase A
      [N.C5, E], [N.Ds5, E], [N.G5, Q], [N.Fs5, Q],
      [N.F5, E], [N.Ds5, E], [N.D5, Q], [N.B4, Q],
      [N.C5, Q], [N.REST, E], [N.G4, E], [N.Ds4, Q],
      [N.D4, H], [N.REST, Q],

      // Phrase B with haunting chromatic lift
      [N.G4, E], [N.C5, E], [N.Ds5, Q], [N.D5, Q],
      [N.Gs4, E], [N.C5, E], [N.F5, Q], [N.Ds5, Q],
      [N.D5, E], [N.F5, E], [N.E5, E], [N.Ds5, E], [N.D5, Q],
      [N.C5, H], [N.REST, Q],
    ];

    this.currentBass = [
      [N.C3, Q], [N.G3, E], [N.Ds3, E], [N.G3, Q],
      [N.F3, Q], [N.C4, E], [N.G3, E], [N.B3, Q],
      [N.C3, Q], [N.G3, E], [N.C4, E], [N.G3, Q],
      [N.G2, H], [N.REST, Q],

      [N.C3, Q], [N.G3, E], [N.C4, E], [N.G3, Q],
      [N.Gs3, Q], [N.Ds4, E], [N.F3, E], [N.C4, Q],
      [N.G3, Q], [N.D4, E], [N.G3, E], [N.B3, Q],
      [N.C3, H], [N.REST, Q],
    ];

    this.musicStep = 0;
    this.playNextMusicSlice();
  }

  private initStarmanMusic() {
    // Classic high-energy Starman invincibility loop
    const S = 0.088;
    this.currentScore = [
      [N.C5, S], [N.C5, S], [N.C5, S], [N.D5, S], [N.C5, S], [N.REST, S], [N.C5, S], [N.D5, S],
      [N.C5, S], [N.D5, S], [N.E5, S], [N.C5, S], [N.D5, S], [N.C5, S], [N.E5, S], [N.REST, S],
      [N.B4, S], [N.B4, S], [N.B4, S], [N.C5, S], [N.B4, S], [N.REST, S], [N.B4, S], [N.C5, S],
      [N.B4, S], [N.C5, S], [N.D5, S], [N.B4, S], [N.C5, S], [N.B4, S], [N.D5, S], [N.REST, S],
    ];
    this.currentBass = [
      [N.F3, S], [N.C4, S], [N.F3, S], [N.C4, S], [N.F3, S], [N.C4, S], [N.F3, S], [N.C4, S],
      [N.F3, S], [N.C4, S], [N.F3, S], [N.C4, S], [N.F3, S], [N.C4, S], [N.F3, S], [N.C4, S],
      [N.G3, S], [N.D4, S], [N.G3, S], [N.D4, S], [N.G3, S], [N.D4, S], [N.G3, S], [N.D4, S],
      [N.G3, S], [N.D4, S], [N.G3, S], [N.D4, S], [N.G3, S], [N.D4, S], [N.G3, S], [N.D4, S],
    ];
    this.musicStep = 0;
    this.playNextMusicSlice();
  }

  private initBonusMusic() {
    // Cheerful, bouncy SMW Bonus Room & Switch Palace chiptune loop
    const E = 0.16;
    const Q = 0.32;

    this.currentScore = [
      // Phrase A: playful syncopated bounce in C Major
      [N.G4, E], [N.E5, E], [N.D5, E], [N.C5, E],
      [N.A4, E], [N.C5, E], [N.G4, Q],
      [N.F4, E], [N.A4, E], [N.G4, E], [N.E4, E],
      [N.D4, E], [N.G4, E], [N.G4, Q],

      // Phrase B: ascending lift & turnaround
      [N.G4, E], [N.E5, E], [N.D5, E], [N.C5, E],
      [N.A4, E], [N.D5, E], [N.B4, Q],
      [N.C5, E], [N.G4, E], [N.E4, E], [N.G4, E],
      [N.C5, Q], [N.REST, Q],

      // Bridge: bright carnival bounce before loop
      [N.F5, E], [N.D5, E], [N.B4, E], [N.G4, E],
      [N.E5, E], [N.C5, E], [N.G4, Q],
      [N.D5, E], [N.B4, E], [N.G4, E], [N.B4, E],
      [N.C5, E], [N.E5, E], [N.G5, Q],
    ];

    this.currentBass = [
      [N.C3, E], [N.G3, E], [N.E3, E], [N.G3, E],
      [N.F3, E], [N.C4, E], [N.C3, Q],
      [N.F3, E], [N.C4, E], [N.C3, E], [N.G3, E],
      [N.G2, E], [N.D3, E], [N.G3, Q],

      [N.C3, E], [N.G3, E], [N.E3, E], [N.G3, E],
      [N.D3, E], [N.A3, E], [N.G3, Q],
      [N.C3, E], [N.G3, E], [N.G2, E], [N.G3, E],
      [N.C3, Q], [N.G2, Q],

      [N.G3, E], [N.D3, E], [N.G2, E], [N.D3, E],
      [N.C3, E], [N.G3, E], [N.E3, Q],
      [N.G2, E], [N.D3, E], [N.G3, E], [N.D3, E],
      [N.C3, E], [N.G3, E], [N.C4, Q],
    ];

    this.musicStep = 0;
    this.playNextMusicSlice();
  }

  private initDesertMusic() {
    const E = 0.14;
    const Q = 0.28;
    this.currentScore = [
      [N.E5, E], [N.F5, E], [N.Gs5, Q], [N.F5, E], [N.E5, E],
      [N.D5, E], [N.E5, E], [N.F5, Q], [N.E5, Q],
      [N.D5, E], [N.C5, E], [N.B4, Q], [N.C5, E], [N.D5, E],
      [N.E5, Q], [N.A4, Q], [N.REST, Q],
    ];
    this.currentBass = [
      [N.A3, E], [N.E4, E], [N.A3, Q], [N.E3, E], [N.A3, E],
      [N.D3, E], [N.A3, E], [N.D3, Q], [N.E3, Q],
      [N.F3, E], [N.C4, E], [N.E3, Q], [N.A3, E], [N.E3, E],
      [N.A2, Q], [N.E3, Q], [N.REST, Q],
    ];
    this.musicStep = 0;
    this.playNextMusicSlice();
  }

  private initSnowMusic() {
    const E = 0.17;
    const Q = 0.34;
    this.currentScore = [
      [N.E5, E], [N.B5, E], [N.G5, Q], [N.E5, E], [N.D5, E],
      [N.C5, Q], [N.G5, E], [N.E5, E], [N.D5, Q],
      [N.A4, E], [N.C5, E], [N.E5, Q], [N.D5, E], [N.B4, E],
      [N.C5, Q], [N.REST, Q],
    ];
    this.currentBass = [
      [N.C3, Q], [N.G3, E], [N.E3, E], [N.C3, Q],
      [N.A3, Q], [N.E3, E], [N.G3, E], [N.G2, Q],
      [N.F3, Q], [N.C4, E], [N.G3, E], [N.G2, Q],
      [N.C3, Q], [N.G2, Q],
    ];
    this.musicStep = 0;
    this.playNextMusicSlice();
  }

  private initSkyMusic() {
    const E = 0.135;
    const Q = 0.27;
    this.currentScore = [
      [N.G4, E], [N.C5, E], [N.E5, E], [N.G5, E], [N.E5, Q],
      [N.F5, E], [N.D5, E], [N.B4, Q], [N.G4, Q],
      [N.A4, E], [N.C5, E], [N.F5, E], [N.E5, E], [N.D5, Q],
      [N.C5, Q], [N.E5, E], [N.G5, E], [N.C6, Q],
    ];
    this.currentBass = [
      [N.C3, E], [N.G3, E], [N.C4, E], [N.G3, E], [N.C3, Q],
      [N.G2, E], [N.D3, E], [N.G3, Q], [N.G2, Q],
      [N.F3, E], [N.C4, E], [N.D3, E], [N.A3, E], [N.G3, Q],
      [N.C3, Q], [N.G3, E], [N.E3, E], [N.C3, Q],
    ];
    this.musicStep = 0;
    this.playNextMusicSlice();
  }

  private initForestMusic() {
    const E = 0.16;
    const Q = 0.32;
    this.currentScore = [
      [N.D5, E], [N.F5, E], [N.A5, Q], [N.G5, E], [N.F5, E],
      [N.E5, Q], [N.C5, E], [N.D5, E], [N.E5, Q],
      [N.F5, E], [N.E5, E], [N.D5, Q], [N.C5, E], [N.A4, E],
      [N.D5, Q], [N.REST, Q],
    ];
    this.currentBass = [
      [N.D3, Q], [N.A3, E], [N.F3, E], [N.D3, Q],
      [N.C3, Q], [N.G3, E], [N.E3, E], [N.A3, Q],
      [N.F3, Q], [N.C4, E], [N.D3, E], [N.A3, Q],
      [N.D3, Q], [N.A2, Q],
    ];
    this.musicStep = 0;
    this.playNextMusicSlice();
  }

  private initVolcanoMusic() {
    const E = 0.13;
    const Q = 0.26;
    this.currentScore = [
      [N.E4, E], [N.G4, E], [N.As4, E], [N.A4, E], [N.E4, Q],
      [N.F4, E], [N.Gs4, E], [N.B4, E], [N.A4, E], [N.E4, Q],
      [N.E5, E], [N.Ds5, E], [N.D5, E], [N.C5, E], [N.B4, Q],
      [N.E4, Q], [N.REST, Q],
    ];
    this.currentBass = [
      [N.E3, E], [N.E3, E], [N.G3, E], [N.Fs3, E], [N.E3, Q],
      [N.D3, E], [N.D3, E], [N.F3, E], [N.E3, E], [N.E3, Q],
      [N.C3, E], [N.B2, E], [N.As2, E], [N.A2, E], [N.G2, Q],
      [N.E2, Q], [N.E3, Q],
    ];
    this.musicStep = 0;
    this.playNextMusicSlice();
  }

  private initNightMusic() {
    const E = 0.165;
    const Q = 0.33;
    this.currentScore = [
      [N.A4, E], [N.C5, E], [N.E5, Q], [N.B4, E], [N.D5, E],
      [N.G5, Q], [N.E5, E], [N.C5, E], [N.A4, Q],
      [N.F4, E], [N.A4, E], [N.C5, Q], [N.E5, E], [N.D5, E],
      [N.B4, Q], [N.REST, Q],
    ];
    this.currentBass = [
      [N.A2, Q], [N.E3, E], [N.A3, E], [N.G2, Q],
      [N.D3, Q], [N.G3, E], [N.E3, E], [N.A2, Q],
      [N.F2, Q], [N.C3, E], [N.F3, E], [N.E3, Q],
      [N.E2, Q], [N.A2, Q],
    ];
    this.musicStep = 0;
    this.playNextMusicSlice();
  }

  private initSunsetMusic() {
    const E = 0.145;
    const Q = 0.29;
    this.currentScore = [
      [N.G4, E], [N.B4, E], [N.D5, Q], [N.G5, E], [N.Fs5, E],
      [N.E5, Q], [N.D5, E], [N.B4, E], [N.A4, Q],
      [N.C5, E], [N.E5, E], [N.G5, Q], [N.Fs5, E], [N.D5, E],
      [N.G5, Q], [N.REST, Q],
    ];
    this.currentBass = [
      [N.G2, Q], [N.D3, E], [N.G3, E], [N.B2, Q],
      [N.C3, Q], [N.G3, E], [N.E3, E], [N.D3, Q],
      [N.C3, Q], [N.G3, E], [N.D3, E], [N.A3, Q],
      [N.G2, Q], [N.D3, Q],
    ];
    this.musicStep = 0;
    this.playNextMusicSlice();
  }

  private initStarWorldMusic() {
    const E = 0.125;
    const Q = 0.25;
    this.currentScore = [
      [N.C5, E], [N.E5, E], [N.G5, E], [N.B5, E], [N.C6, Q],
      [N.A5, E], [N.G5, E], [N.E5, Q], [N.F5, Q],
      [N.D5, E], [N.F5, E], [N.A5, E], [N.G5, E], [N.E5, Q],
      [N.C5, Q], [N.G5, E], [N.C6, E], [N.E6, Q],
    ];
    this.currentBass = [
      [N.C3, E], [N.G3, E], [N.C4, E], [N.G3, E], [N.C3, Q],
      [N.F3, E], [N.C4, E], [N.C3, Q], [N.F3, Q],
      [N.G2, E], [N.D3, E], [N.G3, E], [N.B2, E], [N.C3, Q],
      [N.C3, Q], [N.G3, E], [N.E3, E], [N.C3, Q],
    ];
    this.musicStep = 0;
    this.playNextMusicSlice();
  }

  private initCreditsMusic() {
    // Celebratory Super Mario World inspired ending credits theme
    const E = 0.16;
    const Q = 0.32;
    const H = 0.64;
    this.currentScore = [
      [N.C5, Q], [N.E5, E], [N.G5, E], [N.C6, Q], [N.B5, E], [N.A5, E],
      [N.G5, H], [N.E5, Q], [N.C5, Q],
      [N.F5, Q], [N.A5, E], [N.G5, E], [N.F5, Q], [N.E5, E], [N.D5, E],
      [N.E5, H], [N.G5, Q], [N.REST, Q],
      [N.A5, Q], [N.G5, E], [N.F5, E], [N.E5, Q], [N.F5, E], [N.G5, E],
      [N.A5, Q], [N.B5, Q], [N.C6, H],
      [N.G5, Q], [N.E5, E], [N.C5, E], [N.D5, Q], [N.B4, Q],
      [N.C5, H], [N.REST, Q],
    ];
    this.currentBass = [
      [N.C3, Q], [N.G3, Q], [N.E3, Q], [N.C4, Q],
      [N.G2, Q], [N.D3, Q], [N.G3, Q], [N.C3, Q],
      [N.F2, Q], [N.C3, Q], [N.G2, Q], [N.D3, Q],
      [N.C3, Q], [N.G3, Q], [N.C3, Q], [N.G3, Q],
      [N.F2, Q], [N.C3, Q], [N.E3, Q], [N.G3, Q],
      [N.F3, Q], [N.G3, Q], [N.C3, H],
      [N.E3, Q], [N.C3, Q], [N.G2, Q], [N.G3, Q],
      [N.C3, H], [N.G3, Q],
    ];
    this.musicStep = 0;
    this.playNextMusicSlice();
  }

  private playNextMusicSlice() {
    const targetNode = this.getMusicTargetNode();
    if (
      this.commercialSuspended ||
      this.musicPaused ||
      !(this.musicEnabled || this.soundTestBypassMusicDisable) ||
      !this.ctx ||
      !targetNode ||
      this.currentScore.length === 0
    ) {
      return;
    }
    if (this.ctx.state !== 'running') {
      this.resume();
      return;
    }

    const [noteFreq, noteDur] = this.currentScore[this.musicStep % this.currentScore.length];
    const [bassFreq] = this.currentBass[this.musicStep % this.currentBass.length];

    const now = this.ctx.currentTime;

    // Lead 64-bit dual-detuned SNES chiptune voice with soft anti-click envelope (or Ultra HD digital PCM layer)
    if (noteFreq > 0) {
      const midiNote = Math.max(24, Math.min(96, Math.round(69 + 12 * Math.log2(noteFreq / 440))));
      const digitalOnly = this.digitalAudioMode === 'digital_only';
      const triggeredDigitalLead = this.isDigitalAudioUltraHdEnabled()
        ? this.triggerDigitalSampleLayer(
            now,
            noteDur,
            midiNote,
            0.75,
            -0.08,
            0.25,
            0.12,
            'synth_lead',
            digitalOnly
          )
        : false;
      if (!(digitalOnly && triggeredDigitalLead)) {
        const osc = this.ctx.createOscillator();
        const oscSub = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const subMix = this.ctx.createGain();
        this.apply64BitSfxWave(osc, 'pulse25', 'square');
        osc.frequency.setValueAtTime(noteFreq, now);
        this.apply64BitSfxWave(oscSub, 'snesSupersaw', 'sawtooth');
        oscSub.frequency.setValueAtTime(noteFreq, now);
        if (oscSub.detune) oscSub.detune.setValueAtTime(5, now);
        subMix.gain.setValueAtTime(0.32, now);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.17, now + 0.004);
        gain.gain.exponentialRampToValueAtTime(0.008, now + Math.max(0.02, noteDur * 0.92));

        osc.connect(gain);
        oscSub.connect(subMix);
        subMix.connect(gain);
        gain.connect(targetNode);

        osc.start(now);
        oscSub.start(now);
        osc.stop(now + noteDur);
        oscSub.stop(now + noteDur);
      }
    }

    // Warm Bass 64-bit wavetable+sub voice (or Ultra HD digital bass layer)
    if (bassFreq > 0) {
      const bassMidi = Math.max(21, Math.min(64, Math.round(69 + 12 * Math.log2(bassFreq / 440))));
      const digitalOnly = this.digitalAudioMode === 'digital_only';
      const triggeredDigitalBass = this.isDigitalAudioUltraHdEnabled()
        ? this.triggerDigitalSampleLayer(
            now,
            noteDur,
            bassMidi,
            0.78,
            0,
            0.1,
            0,
            'bass',
            digitalOnly
          )
        : false;
      if (!(digitalOnly && triggeredDigitalBass)) {
        const bOsc = this.ctx.createOscillator();
        const bGain = this.ctx.createGain();
        this.apply64BitSfxWave(bOsc, 'snesBass', 'triangle');
        bOsc.frequency.setValueAtTime(bassFreq, now);

        bGain.gain.setValueAtTime(0.001, now);
        bGain.gain.linearRampToValueAtTime(0.24, now + 0.004);
        bGain.gain.exponentialRampToValueAtTime(0.008, now + Math.max(0.02, noteDur * 0.92));

        bOsc.connect(bGain);
        bGain.connect(targetNode);

        bOsc.start(now);
        bOsc.stop(now + noteDur);
      }
    }

    this.musicStep++;
    this.stopMusicSequence();
    this.musicTimer = window.setTimeout(() => {
      this.musicTimer = null;
      this.playNextMusicSlice();
    }, noteDur * 1000);
  }
}
