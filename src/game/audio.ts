/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Web Audio API Synthesizer for Authentic NES Chiptune Music & Sound Effects
import { CustomMidiBgm, midiNoteToFreq } from './midiBgm.ts';
import { getRepositoryDefaultMidiBgm, RepoMusicTrack } from './midiRepo.ts';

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

  private constructor() {
    // Lazy init on first user touch/click
  }

  public static get(): SoundEngine {
    if (!SoundEngine.instance) {
      SoundEngine.instance = new SoundEngine();
    }
    return SoundEngine.instance;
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
      this.sfxGain.gain.setValueAtTime(0.8, this.ctx.currentTime);
      this.sfxGain.connect(this.masterGain);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.setValueAtTime(0.4, this.ctx.currentTime);
      this.musicGain.connect(this.masterGain);
    } catch {
      // AudioContext not supported or blocked
    }
  }

  public resume() {
    if (this.commercialSuspended) return;
    this.init();
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx
        .resume()
        .then(() => {
          if (
            !this.commercialSuspended &&
            !this.musicPaused &&
            this.musicEnabled &&
            this.currentTrack !== 'none' &&
            this.musicTimer === null &&
            this.customMidiTimer === null &&
            this.ctx?.state === 'running'
          ) {
            if (this.activeCustomMidi && this.activeCustomMidi.notes.length > 0) {
              this.startCustomMidiScheduler();
            } else if (this.currentScore.length > 0) {
              this.playNextMusicSlice();
            } else if (this.currentTrack !== 'custom_midi') {
              this.playMusic(this.currentTrack);
            }
          }
        })
        .catch(() => {});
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
        !this.musicEnabled ||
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

  public getStatus() {
    return {
      muted: this.isMuted,
      volume: this.volume,
      musicEnabled: this.musicEnabled,
      currentTrack: this.currentTrack,
      commercialSuspended: this.commercialSuspended,
      activeMidiSource: this.activeMidiSource,
      activeMidiName: this.activeCustomMidi?.name ?? null,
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

  // --- SOUND EFFECTS ---

  public playJumpSmall() {
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(560, now + 0.14);

    gain.gain.setValueAtTime(0.3, now);
    gain.gain.linearRampToValueAtTime(0.01, now + 0.16);

    osc.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(now);
    osc.stop(now + 0.16);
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

    osc.type = 'square';
    osc.frequency.setValueAtTime(N.B5, now);
    osc.frequency.setValueAtTime(N.E6, now + 0.08);

    gain.gain.setValueAtTime(0.3, now);
    gain.gain.setValueAtTime(0.3, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

    osc.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(now);
    osc.stop(now + 0.35);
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
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();

      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.25, start);
      gain.gain.linearRampToValueAtTime(0.01, start + duration);

      osc.connect(gain);
      gain.connect(this.sfxGain!);

      osc.start(start);
      osc.stop(start + duration);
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
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();

      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.3, start);
      gain.gain.linearRampToValueAtTime(0.01, start + duration);

      osc.connect(gain);
      gain.connect(this.sfxGain!);

      osc.start(start);
      osc.stop(start + duration);
    });
  }

  public play1Up() {
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const notes = [N.E5, N.G5, N.E6, N.C6, N.D6, N.G6];
    const duration = 0.065;
    const now = this.ctx.currentTime;

    notes.forEach((freq, idx) => {
      const start = now + idx * duration;
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();

      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.32, start);
      gain.gain.linearRampToValueAtTime(0.01, start + duration);

      osc.connect(gain);
      gain.connect(this.sfxGain!);

      osc.start(start);
      osc.stop(start + duration);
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
      t += dur + 0.02;
    });
  }

  public playKeyholeClear() {
    this.stopMusic();
    this.resume();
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
      if (!this.commercialSuspended && this.musicEnabled && this.currentTrack !== 'none') {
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

  public playCustomMidi(bgm: CustomMidiBgm) {
    if (!bgm || bgm.notes.length === 0) return;
    this.activeCustomMidi = bgm;
    this.activeMidiSource = 'custom_midi';
    this.currentTrack = 'custom_midi';
    this.musicPaused = false;
    if (!this.musicEnabled || this.commercialSuspended) return;
    this.stopMusicSequence();
    this.resume();
    this.startCustomMidiScheduler();
  }

  public playMusic(track: RepoMusicTrack) {
    this.activeCustomMidi = null;
    this.activeMidiSource = 'none';
    this.currentTrack = track;
    this.musicPaused = false;
    if (!this.musicEnabled || this.commercialSuspended) return;
    this.stopMusicSequence();
    this.resume();

    // Tenta executar o arquivo .mid padrão correspondente no repositório;
    // na ausência do arquivo MIDI no repositório, cai automaticamente na música padrão do projeto.
    const repoMidi = getRepositoryDefaultMidiBgm(track);
    if (repoMidi && repoMidi.notes.length > 0) {
      this.activeCustomMidi = repoMidi;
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
  }

  public stopMusic() {
    this.activeCustomMidi = null;
    this.activeMidiSource = 'none';
    this.currentTrack = 'none';
    this.musicPaused = false;
    this.stopMusicSequence();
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
  }

  private startCustomMidiScheduler() {
    if (
      this.commercialSuspended ||
      this.musicPaused ||
      !this.musicEnabled ||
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
        !this.musicEnabled ||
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
      const horizon = now + 0.24;

      let scheduled = 0;
      while (scheduled < 24) {
        const note = bgm.notes[this.customMidiNextIdx];
        const when = this.customMidiStartTime + this.customMidiLoopNum * loopDur + note.t;
        if (when > horizon) break;

        if (when >= now - 0.03) {
          const playAt = Math.max(now, when);
          const dur = Math.max(0.04, Math.min(2.4, note.d));
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = note.r === 1 ? 'triangle' : 'square';
          osc.frequency.setValueAtTime(midiNoteToFreq(note.m), playAt);

          const peakGain = (note.r === 1 ? 0.22 : note.r === 2 ? 0.1 : 0.16) * note.v;
          gain.gain.setValueAtTime(Math.max(0.015, peakGain), playAt);
          gain.gain.exponentialRampToValueAtTime(0.008, playAt + dur * 0.92);

          osc.connect(gain);
          gain.connect(this.musicGain);
          osc.start(playAt);
          osc.stop(playAt + dur);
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
    this.customMidiTimer = window.setInterval(scheduleSlice, 70);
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
    if (
      this.commercialSuspended ||
      this.musicPaused ||
      !this.musicEnabled ||
      !this.ctx ||
      !this.musicGain ||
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

    // Lead pulse voice
    if (noteFreq > 0) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(noteFreq, now);

      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + noteDur * 0.9);

      osc.connect(gain);
      gain.connect(this.musicGain);

      osc.start(now);
      osc.stop(now + noteDur);
    }

    // Bass triangle voice
    if (bassFreq > 0) {
      const bOsc = this.ctx.createOscillator();
      const bGain = this.ctx.createGain();
      bOsc.type = 'triangle';
      bOsc.frequency.setValueAtTime(bassFreq, now);

      bGain.gain.setValueAtTime(0.25, now);
      bGain.gain.exponentialRampToValueAtTime(0.01, now + noteDur * 0.9);

      bOsc.connect(bGain);
      bGain.connect(this.musicGain);

      bOsc.start(now);
      bOsc.stop(now + noteDur);
    }

    this.musicStep++;
    this.stopMusicSequence();
    this.musicTimer = window.setTimeout(() => {
      this.musicTimer = null;
      this.playNextMusicSlice();
    }, noteDur * 1000);
  }
}
