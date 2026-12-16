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

export type SnesSynthProfile =
  | 'workstation_128bit'
  | 'workstation_64bit'
  | 'workstation_32bit'
  | 'studio_hd'
  | 'snes_classic'
  | 'arcade_fm'
  | 'symphonic_ultra';

export type SnesInstrumentPreset =
  | 'grand_piano'
  | 'bright_acoustic_piano'
  | 'electric_grand_cp80'
  | 'honky_tonk_piano'
  | 'electric_piano'
  | 'rhodes_tine_ep'
  | 'harpsichord_clav'
  | 'clavinet_funk'
  | 'celesta_pure_64bit'
  | 'celesta_glockenspiel'
  | 'music_box'
  | 'chromatic_bell'
  | 'marimba_xylophone'
  | 'xylophone_bright'
  | 'tubular_bells'
  | 'dulcimer_santoor'
  | 'hammond_b3_jazz'
  | 'percussive_organ'
  | 'rock_organ'
  | 'drawbar_organ'
  | 'cathedral_pipe_organ'
  | 'accordion_bandoneon'
  | 'harmonica_blues'
  | 'tango_bandoneon'
  | 'nylon_guitar'
  | 'acoustic_guitar'
  | 'jazz_guitar_hollow'
  | 'clean_guitar'
  | 'muted_guitar'
  | 'distortion_guitar'
  | 'overdrive_guitar'
  | 'guitar_harmonics_64bit'
  | 'acoustic_upright_bass'
  | 'finger_bass'
  | 'picked_bass'
  | 'fretless_bass'
  | 'slap_bass'
  | 'slap_bass_synth_64bit'
  | 'synth_bass'
  | 'synth_bass_acid'
  | 'violin_solo'
  | 'viola_chamber'
  | 'cello_contrabass'
  | 'contrabass_arco'
  | 'tremolo_strings'
  | 'strings_ensemble'
  | 'slow_strings_cinema'
  | 'synth_strings_warm'
  | 'synth_strings_analog'
  | 'pizzicato'
  | 'orchestral_harp'
  | 'timpani'
  | 'choir_pad'
  | 'voice_ooh_pad'
  | 'synth_choir_vox'
  | 'orchestra_hit'
  | 'trumpet_horn'
  | 'trombone_slide'
  | 'tuba_low_brass'
  | 'muted_trumpet_jazz'
  | 'french_horn'
  | 'brass_section'
  | 'synth_brass'
  | 'analog_brass_64bit'
  | 'soprano_sax_expressive'
  | 'alto_sax_smooth'
  | 'sax_reed'
  | 'oboe_clarinet'
  | 'english_horn_cor'
  | 'bassoon_double_reed'
  | 'clarinet_wood_64bit'
  | 'piccolo_high'
  | 'flute_ocarina'
  | 'pan_flute_whistle'
  | 'ocarina_celestial'
  | 'pulse_lead_25'
  | 'saw_lead'
  | 'pulse_lead_12'
  | 'chiffer_lead_32bit'
  | 'voice_lead_solo'
  | 'supersaw_fifth_lead'
  | 'fantasia_pad'
  | 'warm_pad'
  | 'polysynth_sweep'
  | 'bowed_glass_pad'
  | 'sweep_pad_64bit'
  | 'crystal_celesta'
  | 'sitar_koto'
  | 'ethnic_pluck'
  | 'koto_japanese_64bit'
  | 'kalimba_thumb_piano'
  | 'bagpipe_folk'
  | 'steel_perc'
  | 'taiko_melodic_drum'
  | 'melodic_tom_concert'
  | 'fx_synth'
  | 'baritone_sax_fullhd'
  | 'recorder_wood_fullhd'
  | 'bottle_chime_fullhd'
  | 'shakuhachi_zen_fullhd'
  | 'whistle_lyric_fullhd'
  | 'chiff_crystal_fullhd'
  | 'bass_lead_fullhd'
  | 'choir_halo_fullhd'
  | 'metallic_halo_fullhd'
  | 'sweep_cinema_fullhd'
  | 'soundtrack_fullhd'
  | 'atmosphere_hd_fullhd'
  | 'brightness_bell_fullhd'
  | 'goblins_synth_fullhd'
  | 'shamisen_master_fullhd'
  | 'fiddle_concert_fullhd';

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
  | 'metallicHat'
  | 'snesMarimba'
  | 'snesAccordion'
  | 'snesSoloViolin'
  | 'snesCello'
  | 'snesTrumpet'
  | 'snesClarinet'
  | 'snesWarmPad'
  | 'snesSitar'
  | 'snesBrightPiano'
  | 'snesPipeOrgan'
  | 'snesDistGuitar'
  | 'snesTrombone'
  | 'snesFrenchHorn'
  | 'snesAcidBass'
  | 'snesSupersaw'
  | 'snesKalimba'
  | 'snesClavinet'
  | 'snesPercOrgan'
  | 'snesJazzGuitar'
  | 'snesContrabass'
  | 'snesSynthStrings'
  | 'snesAltoSax'
  | 'snesBowedGlass'
  | 'snesLeadWire'
  | 'snesCp80'
  | 'snesHammondB3'
  | 'snesSlapSynth'
  | 'snesChamberViola'
  | 'snesMutedTrumpet'
  | 'snesSopranoSax'
  | 'snesVoiceLead'
  | 'snesKoto'
  | 'snesSteinwayD'
  | 'snesRhodesMk1'
  | 'snesHarpsichordHD'
  | 'snesMarimbaConcert'
  | 'snesNylonConcert'
  | 'snesStratClean'
  | 'snesPrecisionBass'
  | 'snesViennaStrings'
  | 'snesStudioHarp'
  | 'snesAngelChoir'
  | 'snesRoyalBrass'
  | 'snesConcertFlute'
  | 'snesSuperLeadHD'
  | 'snesCinemaPadHD'
  | 'snesOcarinaTime'
  | 'snesShamisenHD';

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
  attackClickAmp?: number;
  attackClickHz?: number;
  harmonicFifthMix?: number;
  pitchScoopCents?: number;
  overdrive?: boolean;
  pitchDropRatio?: number;
  pitchDropSec?: number;
  chorusSend?: number;
  stereoWidth?: number;
  subWeight?: number;
  formantHz?: number;
  tremoloRateHz?: number;
  tremoloDepth?: number;
  bodyResonanceHz?: number;
  bodyResonanceGainDb?: number;
  airSparkleDb?: number;
  sympatheticOvertones?: number;
}

export type SnesInstrumentCategory =
  | 'teclas'
  | 'cordas'
  | 'metais_sopros'
  | 'guitarras_baixos'
  | 'sintetizador'
  | 'etnico_perc';

export interface SnesInstrumentCatalogEntry {
  preset: SnesInstrumentPreset;
  label: string;
  category: SnesInstrumentCategory;
  gmProgram: number;
  role: 0 | 1 | 2;
  color: string;
}

export const SNES_INSTRUMENT_CATALOG: readonly SnesInstrumentCatalogEntry[] = [
  { preset: 'grand_piano', label: 'Piano de Cauda', category: 'teclas', gmProgram: 0, role: 2, color: '#f59e0b' },
  { preset: 'bright_acoustic_piano', label: 'Piano Brilhante Concerto', category: 'teclas', gmProgram: 1, role: 2, color: '#fbbf24' },
  { preset: 'electric_grand_cp80', label: 'Piano Elétrico CP-80 64-Bit', category: 'teclas', gmProgram: 2, role: 2, color: '#fcd34d' },
  { preset: 'honky_tonk_piano', label: 'Piano Honky-Tonk', category: 'teclas', gmProgram: 3, role: 2, color: '#fbbf24' },
  { preset: 'electric_piano', label: 'Piano Elétrico FM', category: 'teclas', gmProgram: 4, role: 2, color: '#fde047' },
  { preset: 'rhodes_tine_ep', label: 'Rhodes Tine Chorus 32-Bit', category: 'teclas', gmProgram: 5, role: 2, color: '#fef08a' },
  { preset: 'harpsichord_clav', label: 'Cravo / Clavinova', category: 'teclas', gmProgram: 6, role: 2, color: '#d97706' },
  { preset: 'clavinet_funk', label: 'Clavinet Funk D6', category: 'teclas', gmProgram: 7, role: 2, color: '#b45309' },
  { preset: 'celesta_pure_64bit', label: 'Celesta Sinfônica 64-Bit', category: 'teclas', gmProgram: 8, role: 0, color: '#fef3c7' },
  { preset: 'celesta_glockenspiel', label: 'Celesta / Glockenspiel', category: 'teclas', gmProgram: 9, role: 0, color: '#fef9c3' },
  { preset: 'music_box', label: 'Caixa de Música / Celesta', category: 'teclas', gmProgram: 10, role: 0, color: '#fef08a' },
  { preset: 'chromatic_bell', label: 'Vibrafone / Sinos', category: 'teclas', gmProgram: 11, role: 0, color: '#facc15' },
  { preset: 'marimba_xylophone', label: 'Marimba / Xilofone', category: 'etnico_perc', gmProgram: 12, role: 0, color: '#fb923c' },
  { preset: 'xylophone_bright', label: 'Xilofone Brilhante Concerto', category: 'etnico_perc', gmProgram: 13, role: 0, color: '#fdba74' },
  { preset: 'tubular_bells', label: 'Sinos Tubulares', category: 'etnico_perc', gmProgram: 14, role: 0, color: '#fcd34d' },
  { preset: 'dulcimer_santoor', label: 'Dulcimer / Santoor', category: 'etnico_perc', gmProgram: 15, role: 0, color: '#fbbf24' },
  { preset: 'hammond_b3_jazz', label: 'Órgão B3 Jazz Drawbar 64-Bit', category: 'teclas', gmProgram: 16, role: 2, color: '#d97706' },
  { preset: 'percussive_organ', label: 'Órgão Jazz Percussivo', category: 'teclas', gmProgram: 17, role: 2, color: '#f59e0b' },
  { preset: 'rock_organ', label: 'Órgão Rock / Leslie', category: 'teclas', gmProgram: 18, role: 2, color: '#ca8a04' },
  { preset: 'drawbar_organ', label: 'Órgão Hammond / Drawbar', category: 'teclas', gmProgram: 19, role: 2, color: '#eab308' },
  { preset: 'cathedral_pipe_organ', label: 'Órgão de Tubos Catedral', category: 'teclas', gmProgram: 20, role: 2, color: '#a16207' },
  { preset: 'accordion_bandoneon', label: 'Acordeão / Bandoneon', category: 'teclas', gmProgram: 21, role: 0, color: '#fdba74' },
  { preset: 'harmonica_blues', label: 'Gaita Blues / Harmônica', category: 'teclas', gmProgram: 22, role: 0, color: '#f97316' },
  { preset: 'tango_bandoneon', label: 'Bandoneon Tango 64-Bit', category: 'teclas', gmProgram: 23, role: 0, color: '#fb923c' },
  { preset: 'nylon_guitar', label: 'Violão Clássico (Nylon)', category: 'guitarras_baixos', gmProgram: 24, role: 2, color: '#a3e635' },
  { preset: 'acoustic_guitar', label: 'Violão de Aço', category: 'guitarras_baixos', gmProgram: 25, role: 2, color: '#84cc16' },
  { preset: 'jazz_guitar_hollow', label: 'Guitarra Jazz Acústica', category: 'guitarras_baixos', gmProgram: 26, role: 2, color: '#65a30d' },
  { preset: 'clean_guitar', label: 'Guitarra Limpa / Chorus', category: 'guitarras_baixos', gmProgram: 27, role: 2, color: '#4ade80' },
  { preset: 'muted_guitar', label: 'Guitarra Funk Abafada', category: 'guitarras_baixos', gmProgram: 28, role: 2, color: '#22c55e' },
  { preset: 'distortion_guitar', label: 'Guitarra Distorção Heavy', category: 'guitarras_baixos', gmProgram: 29, role: 0, color: '#15803d' },
  { preset: 'overdrive_guitar', label: 'Guitarra Overdrive / Rock', category: 'guitarras_baixos', gmProgram: 30, role: 0, color: '#16a34a' },
  { preset: 'guitar_harmonics_64bit', label: 'Harmônicos de Guitarra 64-Bit', category: 'guitarras_baixos', gmProgram: 31, role: 0, color: '#86efac' },
  { preset: 'acoustic_upright_bass', label: 'Contrabaixo Acústico', category: 'guitarras_baixos', gmProgram: 32, role: 1, color: '#38bdf8' },
  { preset: 'finger_bass', label: 'Baixo Dedilhado', category: 'guitarras_baixos', gmProgram: 33, role: 1, color: '#60a5fa' },
  { preset: 'picked_bass', label: 'Baixo com Palheta', category: 'guitarras_baixos', gmProgram: 34, role: 1, color: '#2563eb' },
  { preset: 'fretless_bass', label: 'Baixo Fretless', category: 'guitarras_baixos', gmProgram: 35, role: 1, color: '#818cf8' },
  { preset: 'slap_bass', label: 'Baixo Slap Funk', category: 'guitarras_baixos', gmProgram: 36, role: 1, color: '#3b82f6' },
  { preset: 'slap_bass_synth_64bit', label: 'Baixo Slap Studio 64-Bit', category: 'guitarras_baixos', gmProgram: 37, role: 1, color: '#93c5fd' },
  { preset: 'synth_bass', label: 'Baixo Synth 16-Bit', category: 'guitarras_baixos', gmProgram: 38, role: 1, color: '#6366f1' },
  { preset: 'synth_bass_acid', label: 'Baixo Synth Reso / Acid', category: 'guitarras_baixos', gmProgram: 39, role: 1, color: '#4f46e5' },
  { preset: 'violin_solo', label: 'Violino / Viola Solo', category: 'cordas', gmProgram: 40, role: 0, color: '#22d3ee' },
  { preset: 'viola_chamber', label: 'Viola de Câmara 64-Bit', category: 'cordas', gmProgram: 41, role: 0, color: '#06b6d4' },
  { preset: 'cello_contrabass', label: 'Violoncelo Profundo', category: 'cordas', gmProgram: 42, role: 2, color: '#06b6d4' },
  { preset: 'contrabass_arco', label: 'Contrabaixo Arco Sinfônico', category: 'cordas', gmProgram: 43, role: 1, color: '#0e7490' },
  { preset: 'tremolo_strings', label: 'Cordas Tremolo Cinema', category: 'cordas', gmProgram: 44, role: 2, color: '#0891b2' },
  { preset: 'pizzicato', label: 'Cordas Pizzicato', category: 'cordas', gmProgram: 45, role: 2, color: '#67e8f9' },
  { preset: 'orchestral_harp', label: 'Harpa Orquestral', category: 'cordas', gmProgram: 46, role: 2, color: '#a5f3fc' },
  { preset: 'timpani', label: 'Tímpanos Sinfônicos', category: 'etnico_perc', gmProgram: 47, role: 1, color: '#f43f5e' },
  { preset: 'strings_ensemble', label: 'Ensemble de Cordas', category: 'cordas', gmProgram: 48, role: 2, color: '#0ea5e9' },
  { preset: 'slow_strings_cinema', label: 'Cordas Lentas Cinema 64-Bit', category: 'cordas', gmProgram: 49, role: 2, color: '#0284c7' },
  { preset: 'synth_strings_warm', label: 'Synth Strings Estéreo', category: 'cordas', gmProgram: 50, role: 2, color: '#38bdf8' },
  { preset: 'synth_strings_analog', label: 'Synth Strings Analógico 64-Bit', category: 'cordas', gmProgram: 51, role: 2, color: '#7dd3fc' },
  { preset: 'choir_pad', label: 'Coro Vocal / Aah', category: 'cordas', gmProgram: 52, role: 2, color: '#c084fc' },
  { preset: 'voice_ooh_pad', label: 'Coro Suave / Ooh', category: 'cordas', gmProgram: 53, role: 2, color: '#e9d5ff' },
  { preset: 'synth_choir_vox', label: 'Voz Synth / Ethereal Vox', category: 'cordas', gmProgram: 54, role: 2, color: '#d8b4fe' },
  { preset: 'orchestra_hit', label: 'Orchestra Hit Clássico', category: 'cordas', gmProgram: 55, role: 0, color: '#a855f7' },
  { preset: 'trumpet_horn', label: 'Trompete / Trompa Solo', category: 'metais_sopros', gmProgram: 56, role: 0, color: '#ef4444' },
  { preset: 'trombone_slide', label: 'Trombone Expressivo', category: 'metais_sopros', gmProgram: 57, role: 0, color: '#b91c1c' },
  { preset: 'tuba_low_brass', label: 'Tuba / Metais Graves', category: 'metais_sopros', gmProgram: 58, role: 1, color: '#dc2626' },
  { preset: 'muted_trumpet_jazz', label: 'Trompete Surdina Jazz 64-Bit', category: 'metais_sopros', gmProgram: 59, role: 0, color: '#fca5a5' },
  { preset: 'french_horn', label: 'Trompa Francesa Nobre', category: 'metais_sopros', gmProgram: 60, role: 0, color: '#f87171' },
  { preset: 'brass_section', label: 'Seção de Metais (Brass)', category: 'metais_sopros', gmProgram: 61, role: 0, color: '#f87171' },
  { preset: 'synth_brass', label: 'Synth Brass Retrô', category: 'metais_sopros', gmProgram: 62, role: 0, color: '#fb7185' },
  { preset: 'analog_brass_64bit', label: 'Brass Analógico 64-Bit', category: 'metais_sopros', gmProgram: 63, role: 0, color: '#fda4af' },
  { preset: 'soprano_sax_expressive', label: 'Sax Soprano Lírico 64-Bit', category: 'metais_sopros', gmProgram: 64, role: 0, color: '#fed7aa' },
  { preset: 'alto_sax_smooth', label: 'Sax Alto Smooth Jazz', category: 'metais_sopros', gmProgram: 65, role: 0, color: '#fb923c' },
  { preset: 'sax_reed', label: 'Saxofone Tenor Expressivo', category: 'metais_sopros', gmProgram: 66, role: 0, color: '#f97316' },
  { preset: 'oboe_clarinet', label: 'Oboé / Clarinete', category: 'metais_sopros', gmProgram: 68, role: 0, color: '#ea580c' },
  { preset: 'english_horn_cor', label: 'Corne Inglês Orquestral', category: 'metais_sopros', gmProgram: 69, role: 0, color: '#9a3412' },
  { preset: 'bassoon_double_reed', label: 'Fagote / Palheta Dupla', category: 'metais_sopros', gmProgram: 70, role: 1, color: '#c2410c' },
  { preset: 'clarinet_wood_64bit', label: 'Clarinete Madeira 64-Bit', category: 'metais_sopros', gmProgram: 71, role: 0, color: '#fdba74' },
  { preset: 'piccolo_high', label: 'Flautim / Piccolo Agudo', category: 'metais_sopros', gmProgram: 72, role: 0, color: '#ffedd5' },
  { preset: 'flute_ocarina', label: 'Flauta Transversa', category: 'metais_sopros', gmProgram: 73, role: 0, color: '#fdba74' },
  { preset: 'pan_flute_whistle', label: 'Flauta Pã / Assobio', category: 'metais_sopros', gmProgram: 75, role: 0, color: '#fed7aa' },
  { preset: 'ocarina_celestial', label: 'Ocarina Celestial', category: 'metais_sopros', gmProgram: 79, role: 0, color: '#fef3c7' },
  { preset: 'pulse_lead_25', label: 'Lead Pulse 25%', category: 'sintetizador', gmProgram: 80, role: 0, color: '#38bdf8' },
  { preset: 'saw_lead', label: 'Lead Sawtooth', category: 'sintetizador', gmProgram: 81, role: 0, color: '#0284c7' },
  { preset: 'pulse_lead_12', label: 'Lead Calliope / Pulse 12%', category: 'sintetizador', gmProgram: 82, role: 0, color: '#7dd3fc' },
  { preset: 'chiffer_lead_32bit', label: 'Lead Wire / Chiffer 32-Bit', category: 'sintetizador', gmProgram: 84, role: 0, color: '#60a5fa' },
  { preset: 'voice_lead_solo', label: 'Lead Vocal Sintético 64-Bit', category: 'sintetizador', gmProgram: 85, role: 0, color: '#a5b4fc' },
  { preset: 'supersaw_fifth_lead', label: 'Lead Supersaw Quinta', category: 'sintetizador', gmProgram: 86, role: 0, color: '#0ea5e9' },
  { preset: 'fantasia_pad', label: 'Pad Fantasia FM', category: 'sintetizador', gmProgram: 88, role: 2, color: '#e879f9' },
  { preset: 'warm_pad', label: 'Warm Analog Pad', category: 'sintetizador', gmProgram: 89, role: 2, color: '#d946ef' },
  { preset: 'polysynth_sweep', label: 'Polysynth / Pad Sweep', category: 'sintetizador', gmProgram: 90, role: 2, color: '#c026d3' },
  { preset: 'bowed_glass_pad', label: 'Cristal Arco / Glass 32-Bit', category: 'sintetizador', gmProgram: 92, role: 2, color: '#a855f7' },
  { preset: 'sweep_pad_64bit', label: 'Sweep Pad Atmosférico 64-Bit', category: 'sintetizador', gmProgram: 95, role: 2, color: '#f0abfc' },
  { preset: 'crystal_celesta', label: 'Cristal / Chuva Atmosfera', category: 'sintetizador', gmProgram: 96, role: 2, color: '#c4b5fd' },
  { preset: 'fx_synth', label: 'Sintetizador FX / Sci-Fi', category: 'sintetizador', gmProgram: 98, role: 2, color: '#a78bfa' },
  { preset: 'sitar_koto', label: 'Sitar / Koto Oriental', category: 'etnico_perc', gmProgram: 104, role: 0, color: '#34d399' },
  { preset: 'ethnic_pluck', label: 'Banjo / Shamisen', category: 'etnico_perc', gmProgram: 105, role: 0, color: '#10b981' },
  { preset: 'koto_japanese_64bit', label: 'Koto Imperial 64-Bit', category: 'etnico_perc', gmProgram: 107, role: 0, color: '#a7f3d0' },
  { preset: 'kalimba_thumb_piano', label: 'Kalimba / Mbira', category: 'etnico_perc', gmProgram: 108, role: 0, color: '#6ee7b7' },
  { preset: 'bagpipe_folk', label: 'Gaita de Fole / Rabeca', category: 'etnico_perc', gmProgram: 109, role: 0, color: '#059669' },
  { preset: 'steel_perc', label: 'Steel Drum Tropical', category: 'etnico_perc', gmProgram: 114, role: 0, color: '#2dd4bf' },
  { preset: 'taiko_melodic_drum', label: 'Taiko / Tom Étnico', category: 'etnico_perc', gmProgram: 116, role: 1, color: '#f43f5e' },
  { preset: 'melodic_tom_concert', label: 'Tom Melódico Sinfônico', category: 'etnico_perc', gmProgram: 117, role: 1, color: '#e11d48' },
  { preset: 'baritone_sax_fullhd', label: 'Sax Barítono Full HD', category: 'metais_sopros', gmProgram: 67, role: 0, color: '#ea580c' },
  { preset: 'recorder_wood_fullhd', label: 'Flauta Doce Concerto Full HD', category: 'metais_sopros', gmProgram: 74, role: 0, color: '#fed7aa' },
  { preset: 'bottle_chime_fullhd', label: 'Garrafa Soprada Cristal Full HD', category: 'metais_sopros', gmProgram: 76, role: 0, color: '#fde68a' },
  { preset: 'shakuhachi_zen_fullhd', label: 'Shakuhachi Bambu Full HD', category: 'metais_sopros', gmProgram: 77, role: 0, color: '#fcd34d' },
  { preset: 'whistle_lyric_fullhd', label: 'Assobio Lírico Full HD', category: 'metais_sopros', gmProgram: 78, role: 0, color: '#fef08a' },
  { preset: 'chiff_crystal_fullhd', label: 'Lead Charang / Chiff Full HD', category: 'sintetizador', gmProgram: 83, role: 0, color: '#60a5fa' },
  { preset: 'bass_lead_fullhd', label: 'Lead Bass + Fifth Full HD', category: 'sintetizador', gmProgram: 87, role: 0, color: '#3b82f6' },
  { preset: 'choir_halo_fullhd', label: 'Pad Coro Polifônico Full HD', category: 'sintetizador', gmProgram: 91, role: 2, color: '#c084fc' },
  { preset: 'metallic_halo_fullhd', label: 'Pad Metálico Etéreo Full HD', category: 'sintetizador', gmProgram: 93, role: 2, color: '#d8b4fe' },
  { preset: 'sweep_cinema_fullhd', label: 'Pad Halo Cinema Full HD', category: 'sintetizador', gmProgram: 94, role: 2, color: '#e879f9' },
  { preset: 'soundtrack_fullhd', label: 'Trilha Atmosférica Full HD', category: 'sintetizador', gmProgram: 97, role: 2, color: '#a78bfa' },
  { preset: 'atmosphere_hd_fullhd', label: 'Atmosfera Cristal Full HD', category: 'sintetizador', gmProgram: 99, role: 2, color: '#c4b5fd' },
  { preset: 'brightness_bell_fullhd', label: 'Brilho Celestial Full HD', category: 'sintetizador', gmProgram: 100, role: 0, color: '#ddd6fe' },
  { preset: 'goblins_synth_fullhd', label: 'Pad Goblins / Echoes Full HD', category: 'sintetizador', gmProgram: 101, role: 2, color: '#8b5cf6' },
  { preset: 'shamisen_master_fullhd', label: 'Shamisen Mestre Full HD', category: 'etnico_perc', gmProgram: 106, role: 0, color: '#34d399' },
  { preset: 'fiddle_concert_fullhd', label: 'Rabeca / Fiddle Concerto Full HD', category: 'etnico_perc', gmProgram: 110, role: 0, color: '#10b981' },
] as const;

export function getSnesInstrumentCatalogEntry(
  program: number | undefined,
  role: 0 | 1 | 2 | 3 = 0
): SnesInstrumentCatalogEntry {
  const preset = classifySnesInstrument(program, role);
  return (
    SNES_INSTRUMENT_CATALOG.find(entry => entry.preset === preset) ??
    SNES_INSTRUMENT_CATALOG[0]
  );
}

export function classifySnesInstrument(
  program: number | undefined,
  role: 0 | 1 | 2 | 3
): SnesInstrumentPreset {
  if (typeof program === 'number' && Number.isFinite(program) && program >= 0) {
    const p = Math.max(0, Math.min(127, Math.round(program)));
    if (p === 0) return 'grand_piano';
    if (p === 1) return 'bright_acoustic_piano';
    if (p === 2) return 'electric_grand_cp80';
    if (p === 3) return 'honky_tonk_piano';
    if (p === 4) return 'electric_piano';
    if (p === 5) return 'rhodes_tine_ep';
    if (p === 6) return 'harpsichord_clav';
    if (p === 7) return 'clavinet_funk';
    if (p === 8) return 'celesta_pure_64bit';
    if (p === 9) return 'celesta_glockenspiel';
    if (p === 10) return 'music_box';
    if (p === 11) return 'chromatic_bell';
    if (p === 12) return 'marimba_xylophone';
    if (p === 13) return 'xylophone_bright';
    if (p === 14) return 'tubular_bells';
    if (p === 15) return 'dulcimer_santoor';
    if (p === 16) return 'hammond_b3_jazz';
    if (p === 17) return 'percussive_organ';
    if (p === 18) return 'rock_organ';
    if (p === 19) return 'drawbar_organ';
    if (p === 20) return 'cathedral_pipe_organ';
    if (p === 21) return 'accordion_bandoneon';
    if (p === 22) return 'harmonica_blues';
    if (p === 23) return 'tango_bandoneon';
    if (p === 24) return 'nylon_guitar';
    if (p === 25) return 'acoustic_guitar';
    if (p === 26) return 'jazz_guitar_hollow';
    if (p === 27) return 'clean_guitar';
    if (p === 28) return 'muted_guitar';
    if (p === 29) return 'distortion_guitar';
    if (p === 30) return 'overdrive_guitar';
    if (p === 31) return 'guitar_harmonics_64bit';
    if (p === 32) return 'acoustic_upright_bass';
    if (p === 33) return 'finger_bass';
    if (p === 34) return 'picked_bass';
    if (p === 35) return 'fretless_bass';
    if (p === 36) return 'slap_bass';
    if (p === 37) return 'slap_bass_synth_64bit';
    if (p === 38) return 'synth_bass';
    if (p === 39) return 'synth_bass_acid';
    if (p === 40) return 'violin_solo';
    if (p === 41) return 'viola_chamber';
    if (p === 42) return 'cello_contrabass';
    if (p === 43) return 'contrabass_arco';
    if (p === 44) return 'tremolo_strings';
    if (p === 45) return 'pizzicato';
    if (p === 46) return 'orchestral_harp';
    if (p === 47) return 'timpani';
    if (p === 48) return 'strings_ensemble';
    if (p === 49) return 'slow_strings_cinema';
    if (p === 50) return 'synth_strings_warm';
    if (p === 51) return 'synth_strings_analog';
    if (p === 52) return 'choir_pad';
    if (p === 53) return 'voice_ooh_pad';
    if (p === 54) return 'synth_choir_vox';
    if (p === 55) return 'orchestra_hit';
    if (p === 56) return 'trumpet_horn';
    if (p === 57) return 'trombone_slide';
    if (p === 58) return 'tuba_low_brass';
    if (p === 59) return 'muted_trumpet_jazz';
    if (p === 60) return 'french_horn';
    if (p === 61) return 'brass_section';
    if (p === 62) return 'synth_brass';
    if (p === 63) return 'analog_brass_64bit';
    if (p === 64) return 'soprano_sax_expressive';
    if (p === 65) return 'alto_sax_smooth';
    if (p === 66) return 'sax_reed';
    if (p === 67) return 'baritone_sax_fullhd';
    if (p === 68) return 'oboe_clarinet';
    if (p === 69) return 'english_horn_cor';
    if (p === 70) return 'bassoon_double_reed';
    if (p === 71) return 'clarinet_wood_64bit';
    if (p === 72) return 'piccolo_high';
    if (p === 73) return 'flute_ocarina';
    if (p === 74) return 'recorder_wood_fullhd';
    if (p === 75) return 'pan_flute_whistle';
    if (p === 76) return 'bottle_chime_fullhd';
    if (p === 77) return 'shakuhachi_zen_fullhd';
    if (p === 78) return 'whistle_lyric_fullhd';
    if (p === 79) return 'ocarina_celestial';
    if (p === 80) return 'pulse_lead_25';
    if (p === 81) return 'saw_lead';
    if (p === 82) return 'pulse_lead_12';
    if (p === 83) return 'chiff_crystal_fullhd';
    if (p === 84) return 'chiffer_lead_32bit';
    if (p === 85) return 'voice_lead_solo';
    if (p === 86) return 'supersaw_fifth_lead';
    if (p === 87) return 'bass_lead_fullhd';
    if (p === 88) return 'fantasia_pad';
    if (p === 89) return 'warm_pad';
    if (p === 90) return 'polysynth_sweep';
    if (p === 91) return 'choir_halo_fullhd';
    if (p === 92) return 'bowed_glass_pad';
    if (p === 93) return 'metallic_halo_fullhd';
    if (p === 94) return 'sweep_cinema_fullhd';
    if (p === 95) return 'sweep_pad_64bit';
    if (p === 96) return 'crystal_celesta';
    if (p === 97) return 'soundtrack_fullhd';
    if (p === 99) return 'atmosphere_hd_fullhd';
    if (p === 100) return 'brightness_bell_fullhd';
    if (p === 101) return 'goblins_synth_fullhd';
    if (p <= 103) return 'fx_synth';
    if (p === 104) return 'sitar_koto';
    if (p === 105) return 'ethnic_pluck';
    if (p === 106) return 'shamisen_master_fullhd';
    if (p === 107) return 'koto_japanese_64bit';
    if (p === 108) return 'kalimba_thumb_piano';
    if (p === 109) return 'bagpipe_folk';
    if (p === 110) return 'fiddle_concert_fullhd';
    if (p === 111) return 'bagpipe_folk';
    if (p <= 114) return 'steel_perc';
    if (p === 115 || p === 116) return 'taiko_melodic_drum';
    if (p <= 119) return 'melodic_tom_concert';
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
    case 'honky_tonk_piano':
      return {
        preset,
        waveId: 'snesPiano',
        subWaveId: 'snesHarpsi',
        baseAmp: 0.2,
        attackSec: 0.003,
        decaySec: 0.44,
        sustainLevel: 0.34,
        releaseSec: 0.09,
        filterMult: 6.4,
        filterMinHz: 520,
        filterMaxHz: 9000,
        filterQ: 0.9,
        filterDecayMult: 0.42,
        detuneCents: 16,
        subMix: 0.42,
        subOctaveMult: 1,
        echoSend: 0.46,
        chorusSend: 0.54,
        stereoWidth: 0.38,
        attackClickAmp: 0.055,
        attackClickHz: 3200,
        vibratoDepthCents: 0,
        vibratoDelaySec: 0.2,
        vibratoRateHz: 5,
      };
    case 'music_box':
      return {
        preset,
        waveId: 'snesFlute',
        subWaveId: 'snesPiano',
        baseAmp: 0.19,
        attackSec: 0.002,
        decaySec: 0.42,
        sustainLevel: 0.16,
        releaseSec: 0.14,
        filterMult: 7.2,
        filterMinHz: 850,
        filterMaxHz: 10200,
        filterQ: 0.7,
        filterDecayMult: 0.56,
        detuneCents: 3,
        subMix: 0.24,
        subOctaveMult: 2,
        echoSend: 0.74,
        chorusSend: 0.58,
        stereoWidth: 0.42,
        fmRatio: 5.0,
        fmIndexHz: 420,
        fmDecaySec: 0.08,
        fmShimmerRatio: 11.0,
        fmShimmerIndexHz: 170,
        vibratoDepthCents: 0,
        vibratoDelaySec: 0.2,
        vibratoRateHz: 5,
      };
    case 'marimba_xylophone':
      return {
        preset,
        waveId: 'snesMarimba',
        subWaveId: 'snesFlute',
        baseAmp: 0.22,
        attackSec: 0.002,
        decaySec: 0.26,
        sustainLevel: 0.12,
        releaseSec: 0.06,
        filterMult: 5.2,
        filterMinHz: 380,
        filterMaxHz: 6800,
        filterQ: 1.15,
        filterDecayMult: 0.34,
        detuneCents: 2,
        subMix: 0.26,
        subOctaveMult: 2,
        echoSend: 0.52,
        chorusSend: 0.32,
        attackClickAmp: 0.095,
        attackClickHz: 2900,
        fmRatio: 3.98,
        fmIndexHz: 240,
        fmDecaySec: 0.04,
        vibratoDepthCents: 0,
        vibratoDelaySec: 0.2,
        vibratoRateHz: 5,
      };
    case 'tubular_bells':
      return {
        preset,
        waveId: 'snesFlute',
        subWaveId: 'snesChoir',
        baseAmp: 0.21,
        attackSec: 0.003,
        decaySec: 0.78,
        sustainLevel: 0.28,
        releaseSec: 0.22,
        filterMult: 7.4,
        filterMinHz: 540,
        filterMaxHz: 9400,
        filterQ: 0.9,
        filterDecayMult: 0.48,
        detuneCents: 4,
        subMix: 0.32,
        subOctaveMult: 1,
        echoSend: 0.84,
        chorusSend: 0.64,
        stereoWidth: 0.52,
        fmRatio: 2.756,
        fmIndexHz: 960,
        fmDecaySec: 0.28,
        fmShimmerRatio: 5.404,
        fmShimmerIndexHz: 360,
        vibratoDepthCents: 3,
        vibratoDelaySec: 0.16,
        vibratoRateHz: 4.8,
      };
    case 'accordion_bandoneon':
      return {
        preset,
        waveId: 'snesAccordion',
        subWaveId: 'snesReed',
        baseAmp: 0.18,
        attackSec: 0.015,
        decaySec: 0.14,
        sustainLevel: 0.86,
        releaseSec: 0.075,
        filterMult: 5.2,
        filterMinHz: 520,
        filterMaxHz: 6800,
        filterQ: 1.4,
        filterDecayMult: 0.78,
        detuneCents: 13,
        subMix: 0.48,
        subOctaveMult: 1,
        echoSend: 0.48,
        chorusSend: 0.66,
        stereoWidth: 0.46,
        harmonicFifthMix: 0.16,
        breathNoiseAmp: 0.035,
        formantHz: 1340,
        vibratoDepthCents: 10,
        vibratoDelaySec: 0.08,
        vibratoRateHz: 5.8,
      };
    case 'nylon_guitar':
      return {
        preset,
        waveId: 'snesGuitar',
        subWaveId: 'snesFlute',
        baseAmp: 0.2,
        attackSec: 0.004,
        decaySec: 0.4,
        sustainLevel: 0.22,
        releaseSec: 0.08,
        filterMult: 4.4,
        filterMinHz: 340,
        filterMaxHz: 5400,
        filterQ: 0.85,
        filterDecayMult: 0.32,
        detuneCents: 3,
        subMix: 0.3,
        subOctaveMult: 1,
        echoSend: 0.56,
        chorusSend: 0.28,
        attackClickAmp: 0.04,
        attackClickHz: 1750,
        vibratoDepthCents: 4,
        vibratoDelaySec: 0.14,
        vibratoRateHz: 5.0,
      };
    case 'muted_guitar':
      return {
        preset,
        waveId: 'snesGuitar',
        subWaveId: 'pulse12',
        baseAmp: 0.19,
        attackSec: 0.002,
        decaySec: 0.12,
        sustainLevel: 0.14,
        releaseSec: 0.04,
        filterMult: 4.6,
        filterMinHz: 360,
        filterMaxHz: 4600,
        filterQ: 2.2,
        filterDecayMult: 0.25,
        detuneCents: 3,
        subMix: 0.25,
        subOctaveMult: 1,
        echoSend: 0.38,
        attackClickAmp: 0.08,
        attackClickHz: 2500,
        vibratoDepthCents: 0,
        vibratoDelaySec: 0.2,
        vibratoRateHz: 5,
      };
    case 'acoustic_upright_bass':
      return {
        preset,
        waveId: 'snesBass',
        subWaveId: 'snesCello',
        baseAmp: 0.3,
        attackSec: 0.006,
        decaySec: 0.34,
        sustainLevel: 0.48,
        releaseSec: 0.075,
        filterMult: 3.8,
        filterMinHz: 185,
        filterMaxHz: 2800,
        filterQ: 1.15,
        filterDecayMult: 0.32,
        detuneCents: 2,
        subMix: 0.44,
        subOctaveMult: 1,
        echoSend: 0.12,
        subWeight: 0.36,
        attackClickAmp: 0.055,
        attackClickHz: 1150,
        vibratoDepthCents: 4,
        vibratoDelaySec: 0.18,
        vibratoRateHz: 4.6,
      };
    case 'fretless_bass':
      return {
        preset,
        waveId: 'snesBass',
        subWaveId: 'snesFlute',
        baseAmp: 0.29,
        attackSec: 0.008,
        decaySec: 0.3,
        sustainLevel: 0.72,
        releaseSec: 0.07,
        filterMult: 4.6,
        filterMinHz: 240,
        filterMaxHz: 3800,
        filterQ: 2.1,
        filterDecayMult: 0.42,
        detuneCents: 4,
        subMix: 0.52,
        subOctaveMult: 1,
        echoSend: 0.18,
        chorusSend: 0.34,
        subWeight: 0.3,
        formantHz: 680,
        pitchScoopCents: -34,
        vibratoDepthCents: 10,
        vibratoDelaySec: 0.1,
        vibratoRateHz: 5.1,
      };
    case 'violin_solo':
      return {
        preset,
        waveId: 'snesSoloViolin',
        subWaveId: 'snesStrings',
        baseAmp: 0.17,
        attackSec: 0.034,
        decaySec: 0.16,
        sustainLevel: 0.88,
        releaseSec: 0.14,
        filterMult: 5.2,
        filterMinHz: 580,
        filterMaxHz: 6900,
        filterQ: 1.05,
        filterDecayMult: 0.82,
        detuneCents: 6,
        subMix: 0.36,
        subOctaveMult: 1,
        echoSend: 0.66,
        chorusSend: 0.52,
        stereoWidth: 0.42,
        formantHz: 2750,
        breathNoiseAmp: 0.025,
        pitchScoopCents: -22,
        vibratoDepthCents: 14,
        vibratoDelaySec: 0.075,
        vibratoRateHz: 5.8,
      };
    case 'cello_contrabass':
      return {
        preset,
        waveId: 'snesCello',
        subWaveId: 'snesStrings',
        baseAmp: 0.19,
        attackSec: 0.038,
        decaySec: 0.2,
        sustainLevel: 0.86,
        releaseSec: 0.16,
        filterMult: 4.1,
        filterMinHz: 320,
        filterMaxHz: 3900,
        filterQ: 1.1,
        filterDecayMult: 0.78,
        detuneCents: 7,
        subMix: 0.44,
        subOctaveMult: 1,
        echoSend: 0.62,
        chorusSend: 0.56,
        stereoWidth: 0.46,
        subWeight: 0.28,
        formantHz: 780,
        vibratoDepthCents: 12,
        vibratoDelaySec: 0.09,
        vibratoRateHz: 5.1,
      };
    case 'trumpet_horn':
      return {
        preset,
        waveId: 'snesTrumpet',
        subWaveId: 'snesBrass',
        baseAmp: 0.2,
        attackSec: 0.013,
        decaySec: 0.15,
        sustainLevel: 0.84,
        releaseSec: 0.075,
        filterMult: 5.6,
        filterMinHz: 480,
        filterMaxHz: 7600,
        filterQ: 1.55,
        filterDecayMult: 0.7,
        detuneCents: 5,
        subMix: 0.36,
        subOctaveMult: 1,
        echoSend: 0.58,
        chorusSend: 0.38,
        stereoWidth: 0.36,
        formantHz: 1520,
        breathNoiseAmp: 0.03,
        pitchScoopCents: -24,
        vibratoDepthCents: 10,
        vibratoDelaySec: 0.1,
        vibratoRateHz: 5.7,
      };
    case 'tuba_low_brass':
      return {
        preset,
        waveId: 'snesBrass',
        subWaveId: 'snesBass',
        baseAmp: 0.27,
        attackSec: 0.02,
        decaySec: 0.2,
        sustainLevel: 0.8,
        releaseSec: 0.09,
        filterMult: 3.6,
        filterMinHz: 180,
        filterMaxHz: 2600,
        filterQ: 1.35,
        filterDecayMult: 0.54,
        detuneCents: 4,
        subMix: 0.48,
        subOctaveMult: 1,
        echoSend: 0.36,
        subWeight: 0.4,
        formantHz: 520,
        vibratoDepthCents: 5,
        vibratoDelaySec: 0.14,
        vibratoRateHz: 4.8,
      };
    case 'synth_brass':
      return {
        preset,
        waveId: 'warmSaw',
        subWaveId: 'snesBrass',
        baseAmp: 0.19,
        attackSec: 0.015,
        decaySec: 0.22,
        sustainLevel: 0.8,
        releaseSec: 0.085,
        filterMult: 5.8,
        filterMinHz: 480,
        filterMaxHz: 7200,
        filterQ: 2.1,
        filterDecayMult: 0.58,
        detuneCents: 11,
        subMix: 0.54,
        subOctaveMult: 1,
        echoSend: 0.56,
        chorusSend: 0.68,
        stereoWidth: 0.55,
        vibratoDepthCents: 8,
        vibratoDelaySec: 0.1,
        vibratoRateHz: 5.4,
      };
    case 'oboe_clarinet':
      return {
        preset,
        waveId: 'snesClarinet',
        subWaveId: 'snesReed',
        baseAmp: 0.2,
        attackSec: 0.016,
        decaySec: 0.14,
        sustainLevel: 0.86,
        releaseSec: 0.075,
        filterMult: 4.5,
        filterMinHz: 460,
        filterMaxHz: 5600,
        filterQ: 1.7,
        filterDecayMult: 0.72,
        detuneCents: 3,
        subMix: 0.26,
        subOctaveMult: 1,
        echoSend: 0.56,
        chorusSend: 0.34,
        formantHz: 1180,
        breathNoiseAmp: 0.035,
        vibratoDepthCents: 11,
        vibratoDelaySec: 0.095,
        vibratoRateHz: 5.5,
      };
    case 'pan_flute_whistle':
      return {
        preset,
        waveId: 'snesFlute',
        subWaveId: 'pulse50',
        baseAmp: 0.2,
        attackSec: 0.022,
        decaySec: 0.14,
        sustainLevel: 0.85,
        releaseSec: 0.11,
        filterMult: 4.1,
        filterMinHz: 620,
        filterMaxHz: 6000,
        filterQ: 0.75,
        filterDecayMult: 0.78,
        detuneCents: 4,
        subMix: 0.18,
        subOctaveMult: 1,
        echoSend: 0.74,
        chorusSend: 0.42,
        breathNoiseAmp: 0.1,
        vibratoDepthCents: 13,
        vibratoDelaySec: 0.07,
        vibratoRateHz: 5.8,
      };
    case 'warm_pad':
      return {
        preset,
        waveId: 'snesWarmPad',
        subWaveId: 'snesStrings',
        baseAmp: 0.15,
        attackSec: 0.055,
        decaySec: 0.26,
        sustainLevel: 0.88,
        releaseSec: 0.2,
        filterMult: 3.8,
        filterMinHz: 420,
        filterMaxHz: 4400,
        filterQ: 0.8,
        filterDecayMult: 0.82,
        detuneCents: 12,
        subMix: 0.52,
        subOctaveMult: 1,
        echoSend: 0.78,
        chorusSend: 0.9,
        stereoWidth: 0.76,
        harmonicFifthMix: 0.18,
        vibratoDepthCents: 8,
        vibratoDelaySec: 0.12,
        vibratoRateHz: 4.7,
      };
    case 'crystal_celesta':
      return {
        preset,
        waveId: 'snesChoir',
        subWaveId: 'snesFlute',
        baseAmp: 0.17,
        attackSec: 0.008,
        decaySec: 0.42,
        sustainLevel: 0.56,
        releaseSec: 0.18,
        filterMult: 6.8,
        filterMinHz: 680,
        filterMaxHz: 8800,
        filterQ: 1.15,
        filterDecayMult: 0.58,
        detuneCents: 8,
        subMix: 0.42,
        subOctaveMult: 2,
        echoSend: 0.86,
        chorusSend: 0.84,
        stereoWidth: 0.68,
        harmonicFifthMix: 0.2,
        fmRatio: 6.0,
        fmIndexHz: 410,
        fmDecaySec: 0.16,
        fmShimmerRatio: 12.01,
        fmShimmerIndexHz: 210,
        vibratoDepthCents: 7,
        vibratoDelaySec: 0.1,
        vibratoRateHz: 5.3,
      };
    case 'sitar_koto':
      return {
        preset,
        waveId: 'snesSitar',
        subWaveId: 'snesEthnic',
        baseAmp: 0.19,
        attackSec: 0.002,
        decaySec: 0.34,
        sustainLevel: 0.22,
        releaseSec: 0.075,
        filterMult: 6.8,
        filterMinHz: 580,
        filterMaxHz: 8600,
        filterQ: 2.35,
        filterDecayMult: 0.36,
        detuneCents: 6,
        subMix: 0.32,
        subOctaveMult: 1,
        echoSend: 0.62,
        chorusSend: 0.38,
        attackClickAmp: 0.06,
        attackClickHz: 3400,
        pitchScoopCents: -38,
        vibratoDepthCents: 9,
        vibratoDelaySec: 0.09,
        vibratoRateHz: 5.6,
      };
    case 'bagpipe_folk':
      return {
        preset,
        waveId: 'snesAccordion',
        subWaveId: 'snesClarinet',
        baseAmp: 0.18,
        attackSec: 0.012,
        decaySec: 0.14,
        sustainLevel: 0.88,
        releaseSec: 0.065,
        filterMult: 5.2,
        filterMinHz: 560,
        filterMaxHz: 6800,
        filterQ: 1.9,
        filterDecayMult: 0.84,
        detuneCents: 9,
        subMix: 0.4,
        subOctaveMult: 1,
        echoSend: 0.56,
        chorusSend: 0.48,
        harmonicFifthMix: 0.24,
        breathNoiseAmp: 0.03,
        vibratoDepthCents: 9,
        vibratoDelaySec: 0.08,
        vibratoRateHz: 6.0,
      };
    case 'bright_acoustic_piano':
      return {
        preset,
        waveId: 'snesBrightPiano',
        subWaveId: 'snesPiano',
        baseAmp: 0.22,
        attackSec: 0.003,
        decaySec: 0.48,
        sustainLevel: 0.38,
        releaseSec: 0.11,
        filterMult: 7.2,
        filterMinHz: 560,
        filterMaxHz: 10800,
        filterQ: 0.85,
        filterDecayMult: 0.42,
        detuneCents: 6,
        subMix: 0.36,
        subOctaveMult: 2,
        echoSend: 0.48,
        chorusSend: 0.36,
        stereoWidth: 0.32,
        subWeight: 0.16,
        attackClickAmp: 0.045,
        attackClickHz: 3600,
        vibratoDepthCents: 0,
        vibratoDelaySec: 0.2,
        vibratoRateHz: 5,
      };
    case 'celesta_glockenspiel':
      return {
        preset,
        waveId: 'snesFlute',
        subWaveId: 'snesBrightPiano',
        baseAmp: 0.2,
        attackSec: 0.002,
        decaySec: 0.46,
        sustainLevel: 0.22,
        releaseSec: 0.16,
        filterMult: 8.2,
        filterMinHz: 900,
        filterMaxHz: 12000,
        filterQ: 0.75,
        filterDecayMult: 0.56,
        detuneCents: 3,
        subMix: 0.28,
        subOctaveMult: 2,
        echoSend: 0.78,
        chorusSend: 0.62,
        stereoWidth: 0.44,
        fmRatio: 4.0,
        fmIndexHz: 520,
        fmDecaySec: 0.09,
        fmShimmerRatio: 9.02,
        fmShimmerIndexHz: 230,
        vibratoDepthCents: 3,
        vibratoDelaySec: 0.14,
        vibratoRateHz: 5.5,
      };
    case 'rock_organ':
      return {
        preset,
        waveId: 'snesPipeOrgan',
        subWaveId: 'snesOrgan',
        baseAmp: 0.18,
        attackSec: 0.005,
        decaySec: 0.12,
        sustainLevel: 0.9,
        releaseSec: 0.065,
        filterMult: 5.6,
        filterMinHz: 580,
        filterMaxHz: 8200,
        filterQ: 1.25,
        filterDecayMult: 0.86,
        detuneCents: 9,
        subMix: 0.42,
        subOctaveMult: 1,
        echoSend: 0.48,
        chorusSend: 0.76,
        stereoWidth: 0.54,
        overdrive: true,
        tremoloRateHz: 6.4,
        tremoloDepth: 0.18,
        vibratoDepthCents: 10,
        vibratoDelaySec: 0.05,
        vibratoRateHz: 6.4,
      };
    case 'harmonica_blues':
      return {
        preset,
        waveId: 'snesReed',
        subWaveId: 'snesAccordion',
        baseAmp: 0.19,
        attackSec: 0.014,
        decaySec: 0.14,
        sustainLevel: 0.85,
        releaseSec: 0.07,
        filterMult: 5.2,
        filterMinHz: 560,
        filterMaxHz: 6800,
        filterQ: 1.85,
        filterDecayMult: 0.72,
        detuneCents: 5,
        subMix: 0.34,
        subOctaveMult: 1,
        echoSend: 0.52,
        chorusSend: 0.38,
        formantHz: 1580,
        breathNoiseAmp: 0.045,
        pitchScoopCents: -26,
        vibratoDepthCents: 14,
        vibratoDelaySec: 0.07,
        vibratoRateHz: 5.9,
      };
    case 'distortion_guitar':
      return {
        preset,
        waveId: 'snesDistGuitar',
        subWaveId: 'warmSaw',
        baseAmp: 0.18,
        attackSec: 0.003,
        decaySec: 0.22,
        sustainLevel: 0.84,
        releaseSec: 0.08,
        filterMult: 5.6,
        filterMinHz: 680,
        filterMaxHz: 7800,
        filterQ: 2.2,
        filterDecayMult: 0.72,
        detuneCents: 12,
        subMix: 0.56,
        subOctaveMult: 1,
        echoSend: 0.46,
        chorusSend: 0.52,
        stereoWidth: 0.52,
        subWeight: 0.22,
        formantHz: 1850,
        attackClickAmp: 0.06,
        attackClickHz: 3100,
        overdrive: true,
        vibratoDepthCents: 12,
        vibratoDelaySec: 0.08,
        vibratoRateHz: 5.9,
      };
    case 'picked_bass':
      return {
        preset,
        waveId: 'snesBass',
        subWaveId: 'snesGuitar',
        baseAmp: 0.29,
        attackSec: 0.003,
        decaySec: 0.22,
        sustainLevel: 0.66,
        releaseSec: 0.055,
        filterMult: 5.4,
        filterMinHz: 245,
        filterMaxHz: 4600,
        filterQ: 1.8,
        filterDecayMult: 0.34,
        detuneCents: 2,
        subMix: 0.44,
        subOctaveMult: 1,
        echoSend: 0.08,
        subWeight: 0.34,
        attackClickAmp: 0.075,
        attackClickHz: 2400,
        vibratoDepthCents: 0,
        vibratoDelaySec: 0.25,
        vibratoRateHz: 4.5,
      };
    case 'synth_bass_acid':
      return {
        preset,
        waveId: 'snesAcidBass',
        subWaveId: 'pulse25',
        baseAmp: 0.29,
        attackSec: 0.003,
        decaySec: 0.18,
        sustainLevel: 0.72,
        releaseSec: 0.055,
        filterMult: 6.4,
        filterMinHz: 250,
        filterMaxHz: 5800,
        filterQ: 4.2,
        filterDecayMult: 0.26,
        detuneCents: 6,
        subMix: 0.5,
        subOctaveMult: 1,
        echoSend: 0.14,
        chorusSend: 0.26,
        subWeight: 0.38,
        overdrive: true,
        vibratoDepthCents: 0,
        vibratoDelaySec: 0.25,
        vibratoRateHz: 4.5,
      };
    case 'tremolo_strings':
      return {
        preset,
        waveId: 'snesStrings',
        subWaveId: 'snesSoloViolin',
        baseAmp: 0.16,
        attackSec: 0.024,
        decaySec: 0.18,
        sustainLevel: 0.88,
        releaseSec: 0.15,
        filterMult: 4.8,
        filterMinHz: 520,
        filterMaxHz: 5600,
        filterQ: 0.9,
        filterDecayMult: 0.84,
        detuneCents: 12,
        subMix: 0.56,
        subOctaveMult: 1,
        echoSend: 0.72,
        chorusSend: 0.84,
        stereoWidth: 0.68,
        formantHz: 1250,
        tremoloRateHz: 11.5,
        tremoloDepth: 0.26,
        vibratoDepthCents: 10,
        vibratoDelaySec: 0.07,
        vibratoRateHz: 5.5,
      };
    case 'synth_choir_vox':
      return {
        preset,
        waveId: 'snesChoir',
        subWaveId: 'snesWarmPad',
        baseAmp: 0.16,
        attackSec: 0.036,
        decaySec: 0.24,
        sustainLevel: 0.88,
        releaseSec: 0.18,
        filterMult: 4.6,
        filterMinHz: 540,
        filterMaxHz: 5200,
        filterQ: 2.4,
        filterDecayMult: 0.86,
        detuneCents: 12,
        subMix: 0.5,
        subOctaveMult: 1,
        echoSend: 0.82,
        chorusSend: 0.9,
        stereoWidth: 0.78,
        harmonicFifthMix: 0.18,
        formantHz: 1040,
        vibratoDepthCents: 11,
        vibratoDelaySec: 0.08,
        vibratoRateHz: 5.2,
      };
    case 'trombone_slide':
      return {
        preset,
        waveId: 'snesTrombone',
        subWaveId: 'snesBrass',
        baseAmp: 0.22,
        attackSec: 0.018,
        decaySec: 0.18,
        sustainLevel: 0.82,
        releaseSec: 0.08,
        filterMult: 4.6,
        filterMinHz: 310,
        filterMaxHz: 5200,
        filterQ: 1.45,
        filterDecayMult: 0.62,
        detuneCents: 5,
        subMix: 0.42,
        subOctaveMult: 1,
        echoSend: 0.54,
        chorusSend: 0.4,
        stereoWidth: 0.36,
        subWeight: 0.26,
        formantHz: 840,
        pitchScoopCents: -32,
        vibratoDepthCents: 8,
        vibratoDelaySec: 0.11,
        vibratoRateHz: 5.2,
      };
    case 'french_horn':
      return {
        preset,
        waveId: 'snesFrenchHorn',
        subWaveId: 'snesBrass',
        baseAmp: 0.2,
        attackSec: 0.026,
        decaySec: 0.2,
        sustainLevel: 0.86,
        releaseSec: 0.11,
        filterMult: 4.3,
        filterMinHz: 360,
        filterMaxHz: 5400,
        filterQ: 1.15,
        filterDecayMult: 0.68,
        detuneCents: 8,
        subMix: 0.48,
        subOctaveMult: 1,
        echoSend: 0.72,
        chorusSend: 0.62,
        stereoWidth: 0.56,
        subWeight: 0.22,
        formantHz: 740,
        vibratoDepthCents: 7,
        vibratoDelaySec: 0.12,
        vibratoRateHz: 5.0,
      };
    case 'bassoon_double_reed':
      return {
        preset,
        waveId: 'snesClarinet',
        subWaveId: 'snesCello',
        baseAmp: 0.22,
        attackSec: 0.018,
        decaySec: 0.18,
        sustainLevel: 0.84,
        releaseSec: 0.08,
        filterMult: 4.0,
        filterMinHz: 290,
        filterMaxHz: 4200,
        filterQ: 1.9,
        filterDecayMult: 0.68,
        detuneCents: 4,
        subMix: 0.38,
        subOctaveMult: 1,
        echoSend: 0.52,
        chorusSend: 0.34,
        subWeight: 0.24,
        formantHz: 710,
        breathNoiseAmp: 0.03,
        vibratoDepthCents: 9,
        vibratoDelaySec: 0.1,
        vibratoRateHz: 5.3,
      };
    case 'piccolo_high':
      return {
        preset,
        waveId: 'snesFlute',
        subWaveId: 'pulse50',
        baseAmp: 0.19,
        attackSec: 0.012,
        decaySec: 0.1,
        sustainLevel: 0.88,
        releaseSec: 0.08,
        filterMult: 5.2,
        filterMinHz: 860,
        filterMaxHz: 9600,
        filterQ: 0.75,
        filterDecayMult: 0.84,
        detuneCents: 3,
        subMix: 0.24,
        subOctaveMult: 2,
        echoSend: 0.68,
        chorusSend: 0.38,
        breathNoiseAmp: 0.07,
        vibratoDepthCents: 13,
        vibratoDelaySec: 0.075,
        vibratoRateHz: 6.1,
      };
    case 'supersaw_fifth_lead':
      return {
        preset,
        waveId: 'snesSupersaw',
        subWaveId: 'warmSaw',
        baseAmp: 0.18,
        attackSec: 0.006,
        decaySec: 0.18,
        sustainLevel: 0.86,
        releaseSec: 0.09,
        filterMult: 6.2,
        filterMinHz: 640,
        filterMaxHz: 9600,
        filterQ: 1.45,
        filterDecayMult: 0.68,
        detuneCents: 14,
        subMix: 0.54,
        subOctaveMult: 1,
        echoSend: 0.58,
        chorusSend: 0.78,
        stereoWidth: 0.72,
        harmonicFifthMix: 0.28,
        subWeight: 0.18,
        vibratoDepthCents: 10,
        vibratoDelaySec: 0.09,
        vibratoRateHz: 5.6,
      };
    case 'polysynth_sweep':
      return {
        preset,
        waveId: 'snesSupersaw',
        subWaveId: 'snesWarmPad',
        baseAmp: 0.16,
        attackSec: 0.032,
        decaySec: 0.28,
        sustainLevel: 0.84,
        releaseSec: 0.18,
        filterMult: 5.4,
        filterMinHz: 480,
        filterMaxHz: 7600,
        filterQ: 1.65,
        filterDecayMult: 0.54,
        detuneCents: 15,
        subMix: 0.56,
        subOctaveMult: 1,
        echoSend: 0.78,
        chorusSend: 0.9,
        stereoWidth: 0.8,
        vibratoDepthCents: 9,
        vibratoDelaySec: 0.1,
        vibratoRateHz: 5.0,
      };
    case 'kalimba_thumb_piano':
      return {
        preset,
        waveId: 'snesKalimba',
        subWaveId: 'snesFlute',
        baseAmp: 0.21,
        attackSec: 0.002,
        decaySec: 0.32,
        sustainLevel: 0.16,
        releaseSec: 0.08,
        filterMult: 6.2,
        filterMinHz: 460,
        filterMaxHz: 7800,
        filterQ: 1.3,
        filterDecayMult: 0.36,
        detuneCents: 3,
        subMix: 0.28,
        subOctaveMult: 2,
        echoSend: 0.64,
        chorusSend: 0.4,
        stereoWidth: 0.38,
        attackClickAmp: 0.075,
        attackClickHz: 2700,
        fmRatio: 3.0,
        fmIndexHz: 260,
        fmDecaySec: 0.055,
        vibratoDepthCents: 0,
        vibratoDelaySec: 0.2,
        vibratoRateHz: 5,
      };
    case 'rhodes_tine_ep':
      return {
        preset,
        waveId: 'snesFlute',
        subWaveId: 'snesBrightPiano',
        baseAmp: 0.2,
        attackSec: 0.004,
        decaySec: 0.56,
        sustainLevel: 0.34,
        releaseSec: 0.14,
        filterMult: 5.4,
        filterMinHz: 460,
        filterMaxHz: 7800,
        filterQ: 0.85,
        filterDecayMult: 0.44,
        detuneCents: 6,
        subMix: 0.32,
        subOctaveMult: 1,
        echoSend: 0.56,
        chorusSend: 0.82,
        stereoWidth: 0.62,
        tremoloRateHz: 4.4,
        tremoloDepth: 0.24,
        fmRatio: 11.0,
        fmIndexHz: 520,
        fmDecaySec: 0.085,
        fmShimmerRatio: 2.0,
        fmShimmerIndexHz: 110,
        vibratoDepthCents: 2,
        vibratoDelaySec: 0.24,
        vibratoRateHz: 4.5,
      };
    case 'clavinet_funk':
      return {
        preset,
        waveId: 'snesClavinet',
        subWaveId: 'pulse12',
        baseAmp: 0.2,
        attackSec: 0.002,
        decaySec: 0.24,
        sustainLevel: 0.26,
        releaseSec: 0.05,
        filterMult: 7.4,
        filterMinHz: 580,
        filterMaxHz: 10200,
        filterQ: 2.4,
        filterDecayMult: 0.34,
        detuneCents: 4,
        subMix: 0.34,
        subOctaveMult: 1,
        echoSend: 0.34,
        chorusSend: 0.28,
        attackClickAmp: 0.095,
        attackClickHz: 3900,
        vibratoDepthCents: 0,
        vibratoDelaySec: 0.2,
        vibratoRateHz: 5,
      };
    case 'xylophone_bright':
      return {
        preset,
        waveId: 'snesMarimba',
        subWaveId: 'snesKalimba',
        baseAmp: 0.21,
        attackSec: 0.002,
        decaySec: 0.22,
        sustainLevel: 0.09,
        releaseSec: 0.055,
        filterMult: 7.2,
        filterMinHz: 760,
        filterMaxHz: 10800,
        filterQ: 1.5,
        filterDecayMult: 0.28,
        detuneCents: 3,
        subMix: 0.28,
        subOctaveMult: 2,
        echoSend: 0.56,
        attackClickAmp: 0.11,
        attackClickHz: 4400,
        fmRatio: 3.0,
        fmIndexHz: 240,
        fmDecaySec: 0.04,
        vibratoDepthCents: 0,
        vibratoDelaySec: 0.2,
        vibratoRateHz: 5,
      };
    case 'dulcimer_santoor':
      return {
        preset,
        waveId: 'snesSitar',
        subWaveId: 'snesHarpsi',
        baseAmp: 0.19,
        attackSec: 0.002,
        decaySec: 0.44,
        sustainLevel: 0.18,
        releaseSec: 0.1,
        filterMult: 6.4,
        filterMinHz: 520,
        filterMaxHz: 9400,
        filterQ: 1.7,
        filterDecayMult: 0.36,
        detuneCents: 9,
        subMix: 0.42,
        subOctaveMult: 2,
        echoSend: 0.64,
        chorusSend: 0.45,
        stereoWidth: 0.52,
        attackClickAmp: 0.08,
        attackClickHz: 3600,
        vibratoDepthCents: 3,
        vibratoDelaySec: 0.18,
        vibratoRateHz: 5.5,
      };
    case 'percussive_organ':
      return {
        preset,
        waveId: 'snesPercOrgan',
        subWaveId: 'snesOrgan',
        baseAmp: 0.19,
        attackSec: 0.003,
        decaySec: 0.16,
        sustainLevel: 0.84,
        releaseSec: 0.06,
        filterMult: 4.8,
        filterMinHz: 480,
        filterMaxHz: 7400,
        filterQ: 1.2,
        filterDecayMult: 0.58,
        detuneCents: 7,
        subMix: 0.4,
        subOctaveMult: 2,
        echoSend: 0.52,
        chorusSend: 0.54,
        stereoWidth: 0.44,
        fmRatio: 3.0,
        fmIndexHz: 340,
        fmDecaySec: 0.045,
        vibratoDepthCents: 5,
        vibratoDelaySec: 0.14,
        vibratoRateHz: 6.1,
      };
    case 'cathedral_pipe_organ':
      return {
        preset,
        waveId: 'snesPipeOrgan',
        subWaveId: 'snesOrgan',
        baseAmp: 0.18,
        attackSec: 0.022,
        decaySec: 0.24,
        sustainLevel: 0.94,
        releaseSec: 0.2,
        filterMult: 5.2,
        filterMinHz: 420,
        filterMaxHz: 9200,
        filterQ: 0.85,
        filterDecayMult: 0.88,
        detuneCents: 9,
        subMix: 0.55,
        subOctaveMult: 0.5,
        echoSend: 0.86,
        chorusSend: 0.72,
        stereoWidth: 0.74,
        subWeight: 0.28,
        harmonicFifthMix: 0.22,
        vibratoDepthCents: 4,
        vibratoDelaySec: 0.22,
        vibratoRateHz: 5.0,
      };
    case 'jazz_guitar_hollow':
      return {
        preset,
        waveId: 'snesJazzGuitar',
        subWaveId: 'snesFlute',
        baseAmp: 0.21,
        attackSec: 0.005,
        decaySec: 0.36,
        sustainLevel: 0.32,
        releaseSec: 0.09,
        filterMult: 3.8,
        filterMinHz: 340,
        filterMaxHz: 4200,
        filterQ: 0.8,
        filterDecayMult: 0.44,
        detuneCents: 4,
        subMix: 0.26,
        subOctaveMult: 1,
        echoSend: 0.48,
        chorusSend: 0.36,
        stereoWidth: 0.3,
        attackClickAmp: 0.045,
        attackClickHz: 1850,
        vibratoDepthCents: 5,
        vibratoDelaySec: 0.16,
        vibratoRateHz: 5.2,
      };
    case 'contrabass_arco':
      return {
        preset,
        waveId: 'snesContrabass',
        subWaveId: 'snesCello',
        baseAmp: 0.24,
        attackSec: 0.045,
        decaySec: 0.24,
        sustainLevel: 0.88,
        releaseSec: 0.14,
        filterMult: 3.6,
        filterMinHz: 150,
        filterMaxHz: 2400,
        filterQ: 0.85,
        filterDecayMult: 0.72,
        detuneCents: 6,
        subMix: 0.44,
        subOctaveMult: 1,
        echoSend: 0.52,
        chorusSend: 0.42,
        stereoWidth: 0.36,
        subWeight: 0.32,
        pitchScoopCents: -16,
        vibratoDepthCents: 6,
        vibratoDelaySec: 0.14,
        vibratoRateHz: 4.8,
      };
    case 'synth_strings_warm':
      return {
        preset,
        waveId: 'snesSynthStrings',
        subWaveId: 'snesWarmPad',
        baseAmp: 0.16,
        attackSec: 0.06,
        decaySec: 0.3,
        sustainLevel: 0.88,
        releaseSec: 0.22,
        filterMult: 4.8,
        filterMinHz: 420,
        filterMaxHz: 6800,
        filterQ: 0.9,
        filterDecayMult: 0.78,
        detuneCents: 13,
        subMix: 0.54,
        subOctaveMult: 1,
        echoSend: 0.76,
        chorusSend: 0.88,
        stereoWidth: 0.84,
        vibratoDepthCents: 9,
        vibratoDelaySec: 0.12,
        vibratoRateHz: 5.4,
      };
    case 'voice_ooh_pad':
      return {
        preset,
        waveId: 'snesChoir',
        subWaveId: 'snesFlute',
        baseAmp: 0.18,
        attackSec: 0.048,
        decaySec: 0.24,
        sustainLevel: 0.88,
        releaseSec: 0.2,
        filterMult: 3.6,
        filterMinHz: 320,
        filterMaxHz: 3600,
        filterQ: 1.65,
        filterDecayMult: 0.8,
        detuneCents: 10,
        subMix: 0.46,
        subOctaveMult: 1,
        echoSend: 0.8,
        chorusSend: 0.78,
        stereoWidth: 0.72,
        formantHz: 560,
        breathNoiseAmp: 0.032,
        vibratoDepthCents: 10,
        vibratoDelaySec: 0.13,
        vibratoRateHz: 5.1,
      };
    case 'alto_sax_smooth':
      return {
        preset,
        waveId: 'snesAltoSax',
        subWaveId: 'snesReed',
        baseAmp: 0.21,
        attackSec: 0.016,
        decaySec: 0.16,
        sustainLevel: 0.84,
        releaseSec: 0.085,
        filterMult: 4.8,
        filterMinHz: 420,
        filterMaxHz: 5800,
        filterQ: 1.75,
        filterDecayMult: 0.65,
        detuneCents: 4,
        subMix: 0.34,
        subOctaveMult: 1,
        echoSend: 0.54,
        chorusSend: 0.34,
        formantHz: 1180,
        breathNoiseAmp: 0.048,
        pitchScoopCents: -34,
        vibratoDepthCents: 14,
        vibratoDelaySec: 0.095,
        vibratoRateHz: 5.4,
      };
    case 'english_horn_cor':
      return {
        preset,
        waveId: 'snesReed',
        subWaveId: 'snesClarinet',
        baseAmp: 0.2,
        attackSec: 0.022,
        decaySec: 0.16,
        sustainLevel: 0.86,
        releaseSec: 0.085,
        filterMult: 4.1,
        filterMinHz: 360,
        filterMaxHz: 4600,
        filterQ: 1.85,
        filterDecayMult: 0.72,
        detuneCents: 4,
        subMix: 0.32,
        subOctaveMult: 1,
        echoSend: 0.6,
        chorusSend: 0.32,
        formantHz: 1120,
        breathNoiseAmp: 0.038,
        pitchScoopCents: -18,
        vibratoDepthCents: 11,
        vibratoDelaySec: 0.1,
        vibratoRateHz: 5.6,
      };
    case 'ocarina_celestial':
      return {
        preset,
        waveId: 'snesFlute',
        subWaveId: 'snesWarmPad',
        baseAmp: 0.2,
        attackSec: 0.018,
        decaySec: 0.14,
        sustainLevel: 0.88,
        releaseSec: 0.12,
        filterMult: 3.4,
        filterMinHz: 420,
        filterMaxHz: 4200,
        filterQ: 0.85,
        filterDecayMult: 0.84,
        detuneCents: 3,
        subMix: 0.28,
        subOctaveMult: 1,
        echoSend: 0.74,
        chorusSend: 0.56,
        stereoWidth: 0.42,
        breathNoiseAmp: 0.055,
        pitchScoopCents: -22,
        vibratoDepthCents: 13,
        vibratoDelaySec: 0.085,
        vibratoRateHz: 5.5,
      };
    case 'chiffer_lead_32bit':
      return {
        preset,
        waveId: 'snesLeadWire',
        subWaveId: 'pulse25',
        baseAmp: 0.19,
        attackSec: 0.004,
        decaySec: 0.18,
        sustainLevel: 0.82,
        releaseSec: 0.08,
        filterMult: 6.4,
        filterMinHz: 560,
        filterMaxHz: 10200,
        filterQ: 1.5,
        filterDecayMult: 0.62,
        detuneCents: 10,
        subMix: 0.44,
        subOctaveMult: 1,
        echoSend: 0.62,
        chorusSend: 0.66,
        stereoWidth: 0.64,
        fmRatio: 3.0,
        fmIndexHz: 290,
        fmDecaySec: 0.075,
        breathNoiseAmp: 0.036,
        vibratoDepthCents: 11,
        vibratoDelaySec: 0.09,
        vibratoRateHz: 5.7,
      };
    case 'bowed_glass_pad':
      return {
        preset,
        waveId: 'snesBowedGlass',
        subWaveId: 'snesWarmPad',
        baseAmp: 0.15,
        attackSec: 0.075,
        decaySec: 0.36,
        sustainLevel: 0.86,
        releaseSec: 0.26,
        filterMult: 5.4,
        filterMinHz: 480,
        filterMaxHz: 9400,
        filterQ: 1.4,
        filterDecayMult: 0.68,
        detuneCents: 12,
        subMix: 0.48,
        subOctaveMult: 2,
        echoSend: 0.86,
        chorusSend: 0.92,
        stereoWidth: 0.88,
        harmonicFifthMix: 0.24,
        fmRatio: 4.0,
        fmIndexHz: 260,
        fmDecaySec: 0.22,
        vibratoDepthCents: 9,
        vibratoDelaySec: 0.14,
        vibratoRateHz: 5.0,
      };
    case 'melodic_tom_concert':
      return {
        preset,
        waveId: 'snesBass',
        subWaveId: 'snesMarimba',
        baseAmp: 0.26,
        attackSec: 0.002,
        decaySec: 0.24,
        sustainLevel: 0.14,
        releaseSec: 0.065,
        filterMult: 3.8,
        filterMinHz: 180,
        filterMaxHz: 2200,
        filterQ: 1.25,
        filterDecayMult: 0.34,
        detuneCents: 0,
        subMix: 0.24,
        subOctaveMult: 1,
        echoSend: 0.46,
        subWeight: 0.28,
        pitchDropRatio: 1.62,
        pitchDropSec: 0.062,
        attackClickAmp: 0.075,
        attackClickHz: 1150,
        vibratoDepthCents: 0,
        vibratoDelaySec: 0.2,
        vibratoRateHz: 5,
      };
    case 'electric_grand_cp80':
      return {
        preset,
        waveId: 'snesCp80',
        subWaveId: 'snesPiano',
        baseAmp: 0.21,
        attackSec: 0.003,
        decaySec: 0.44,
        sustainLevel: 0.4,
        releaseSec: 0.13,
        filterMult: 6.4,
        filterMinHz: 460,
        filterMaxHz: 9400,
        filterQ: 0.85,
        filterDecayMult: 0.42,
        detuneCents: 6,
        subMix: 0.38,
        subOctaveMult: 2,
        echoSend: 0.52,
        chorusSend: 0.72,
        stereoWidth: 0.48,
        subWeight: 0.22,
        attackClickAmp: 0.048,
        attackClickHz: 3200,
        vibratoDepthCents: 3,
        vibratoDelaySec: 0.18,
        vibratoRateHz: 5.0,
      };
    case 'celesta_pure_64bit':
      return {
        preset,
        waveId: 'snesFlute',
        subWaveId: 'snesCp80',
        baseAmp: 0.2,
        attackSec: 0.002,
        decaySec: 0.48,
        sustainLevel: 0.26,
        releaseSec: 0.16,
        filterMult: 7.4,
        filterMinHz: 780,
        filterMaxHz: 11200,
        filterQ: 0.8,
        filterDecayMult: 0.54,
        detuneCents: 3,
        subMix: 0.3,
        subOctaveMult: 2,
        echoSend: 0.68,
        chorusSend: 0.56,
        stereoWidth: 0.44,
        fmRatio: 3.0,
        fmIndexHz: 420,
        fmDecaySec: 0.11,
        fmShimmerRatio: 6.0,
        fmShimmerIndexHz: 170,
        vibratoDepthCents: 3,
        vibratoDelaySec: 0.16,
        vibratoRateHz: 5.4,
      };
    case 'hammond_b3_jazz':
      return {
        preset,
        waveId: 'snesHammondB3',
        subWaveId: 'snesOrgan',
        baseAmp: 0.18,
        attackSec: 0.005,
        decaySec: 0.12,
        sustainLevel: 0.88,
        releaseSec: 0.07,
        filterMult: 5.4,
        filterMinHz: 560,
        filterMaxHz: 7800,
        filterQ: 0.95,
        filterDecayMult: 0.85,
        detuneCents: 8,
        subMix: 0.34,
        subOctaveMult: 1,
        echoSend: 0.46,
        chorusSend: 0.68,
        stereoWidth: 0.52,
        tremoloRateHz: 6.4,
        tremoloDepth: 0.32,
        vibratoDepthCents: 8,
        vibratoDelaySec: 0.05,
        vibratoRateHz: 6.4,
      };
    case 'tango_bandoneon':
      return {
        preset,
        waveId: 'snesAccordion',
        subWaveId: 'snesReed',
        baseAmp: 0.19,
        attackSec: 0.012,
        decaySec: 0.16,
        sustainLevel: 0.84,
        releaseSec: 0.08,
        filterMult: 5.2,
        filterMinHz: 520,
        filterMaxHz: 7200,
        filterQ: 1.4,
        filterDecayMult: 0.72,
        detuneCents: 11,
        subMix: 0.42,
        subOctaveMult: 1,
        echoSend: 0.52,
        chorusSend: 0.54,
        stereoWidth: 0.46,
        harmonicFifthMix: 0.24,
        formantHz: 1180,
        vibratoDepthCents: 10,
        vibratoDelaySec: 0.08,
        vibratoRateHz: 5.6,
      };
    case 'guitar_harmonics_64bit':
      return {
        preset,
        waveId: 'snesFlute',
        subWaveId: 'snesCp80',
        baseAmp: 0.19,
        attackSec: 0.003,
        decaySec: 0.5,
        sustainLevel: 0.28,
        releaseSec: 0.15,
        filterMult: 7.2,
        filterMinHz: 640,
        filterMaxHz: 10200,
        filterQ: 1.1,
        filterDecayMult: 0.5,
        detuneCents: 4,
        subMix: 0.32,
        subOctaveMult: 2,
        echoSend: 0.68,
        chorusSend: 0.58,
        stereoWidth: 0.48,
        fmRatio: 2.0,
        fmIndexHz: 240,
        fmDecaySec: 0.12,
        vibratoDepthCents: 6,
        vibratoDelaySec: 0.12,
        vibratoRateHz: 5.2,
      };
    case 'slap_bass_synth_64bit':
      return {
        preset,
        waveId: 'snesSlapSynth',
        subWaveId: 'snesAcidBass',
        baseAmp: 0.29,
        attackSec: 0.002,
        decaySec: 0.18,
        sustainLevel: 0.62,
        releaseSec: 0.06,
        filterMult: 6.4,
        filterMinHz: 260,
        filterMaxHz: 5400,
        filterQ: 2.5,
        filterDecayMult: 0.28,
        detuneCents: 4,
        subMix: 0.46,
        subOctaveMult: 1,
        echoSend: 0.1,
        subWeight: 0.34,
        attackClickAmp: 0.065,
        attackClickHz: 2400,
        vibratoDepthCents: 0,
        vibratoDelaySec: 0.25,
        vibratoRateHz: 4.5,
      };
    case 'viola_chamber':
      return {
        preset,
        waveId: 'snesChamberViola',
        subWaveId: 'snesCello',
        baseAmp: 0.17,
        attackSec: 0.028,
        decaySec: 0.18,
        sustainLevel: 0.88,
        releaseSec: 0.14,
        filterMult: 4.8,
        filterMinHz: 440,
        filterMaxHz: 6200,
        filterQ: 0.85,
        filterDecayMult: 0.82,
        detuneCents: 6,
        subMix: 0.36,
        subOctaveMult: 1,
        echoSend: 0.64,
        chorusSend: 0.62,
        stereoWidth: 0.46,
        formantHz: 1120,
        pitchScoopCents: -14,
        vibratoDepthCents: 12,
        vibratoDelaySec: 0.09,
        vibratoRateHz: 5.5,
      };
    case 'slow_strings_cinema':
      return {
        preset,
        waveId: 'snesStrings',
        subWaveId: 'snesChamberViola',
        baseAmp: 0.14,
        attackSec: 0.085,
        decaySec: 0.28,
        sustainLevel: 0.9,
        releaseSec: 0.26,
        filterMult: 4.4,
        filterMinHz: 480,
        filterMaxHz: 5400,
        filterQ: 0.72,
        filterDecayMult: 0.88,
        detuneCents: 13,
        subMix: 0.6,
        subOctaveMult: 1,
        echoSend: 0.78,
        chorusSend: 0.88,
        stereoWidth: 0.78,
        formantHz: 1080,
        vibratoDepthCents: 11,
        vibratoDelaySec: 0.12,
        vibratoRateHz: 5.1,
      };
    case 'synth_strings_analog':
      return {
        preset,
        waveId: 'snesSynthStrings',
        subWaveId: 'snesSupersaw',
        baseAmp: 0.15,
        attackSec: 0.036,
        decaySec: 0.22,
        sustainLevel: 0.86,
        releaseSec: 0.19,
        filterMult: 5.2,
        filterMinHz: 520,
        filterMaxHz: 7400,
        filterQ: 1.05,
        filterDecayMult: 0.78,
        detuneCents: 14,
        subMix: 0.56,
        subOctaveMult: 1,
        echoSend: 0.72,
        chorusSend: 0.86,
        stereoWidth: 0.74,
        vibratoDepthCents: 9,
        vibratoDelaySec: 0.09,
        vibratoRateHz: 5.2,
      };
    case 'muted_trumpet_jazz':
      return {
        preset,
        waveId: 'snesMutedTrumpet',
        subWaveId: 'snesTrumpet',
        baseAmp: 0.19,
        attackSec: 0.011,
        decaySec: 0.15,
        sustainLevel: 0.8,
        releaseSec: 0.08,
        filterMult: 5.8,
        filterMinHz: 680,
        filterMaxHz: 7600,
        filterQ: 2.35,
        filterDecayMult: 0.62,
        detuneCents: 4,
        subMix: 0.26,
        subOctaveMult: 1,
        echoSend: 0.56,
        chorusSend: 0.34,
        stereoWidth: 0.34,
        formantHz: 2150,
        vibratoDepthCents: 10,
        vibratoDelaySec: 0.1,
        vibratoRateHz: 5.8,
      };
    case 'analog_brass_64bit':
      return {
        preset,
        waveId: 'snesSupersaw',
        subWaveId: 'snesBrass',
        baseAmp: 0.18,
        attackSec: 0.018,
        decaySec: 0.18,
        sustainLevel: 0.84,
        releaseSec: 0.09,
        filterMult: 5.4,
        filterMinHz: 460,
        filterMaxHz: 7600,
        filterQ: 1.55,
        filterDecayMult: 0.62,
        detuneCents: 11,
        subMix: 0.54,
        subOctaveMult: 1,
        echoSend: 0.58,
        chorusSend: 0.6,
        stereoWidth: 0.58,
        subWeight: 0.22,
        vibratoDepthCents: 9,
        vibratoDelaySec: 0.11,
        vibratoRateHz: 5.3,
      };
    case 'soprano_sax_expressive':
      return {
        preset,
        waveId: 'snesSopranoSax',
        subWaveId: 'snesAltoSax',
        baseAmp: 0.19,
        attackSec: 0.013,
        decaySec: 0.14,
        sustainLevel: 0.86,
        releaseSec: 0.08,
        filterMult: 5.2,
        filterMinHz: 580,
        filterMaxHz: 7200,
        filterQ: 1.5,
        filterDecayMult: 0.68,
        detuneCents: 4,
        subMix: 0.28,
        subOctaveMult: 1,
        echoSend: 0.58,
        chorusSend: 0.42,
        stereoWidth: 0.38,
        formantHz: 1480,
        breathNoiseAmp: 0.038,
        vibratoDepthCents: 12,
        vibratoDelaySec: 0.08,
        vibratoRateHz: 5.9,
      };
    case 'clarinet_wood_64bit':
      return {
        preset,
        waveId: 'snesClarinet',
        subWaveId: 'snesFlute',
        baseAmp: 0.2,
        attackSec: 0.014,
        decaySec: 0.14,
        sustainLevel: 0.86,
        releaseSec: 0.08,
        filterMult: 4.5,
        filterMinHz: 520,
        filterMaxHz: 6000,
        filterQ: 1.25,
        filterDecayMult: 0.72,
        detuneCents: 3,
        subMix: 0.24,
        subOctaveMult: 1,
        echoSend: 0.56,
        chorusSend: 0.36,
        stereoWidth: 0.32,
        formantHz: 1160,
        breathNoiseAmp: 0.032,
        vibratoDepthCents: 10,
        vibratoDelaySec: 0.1,
        vibratoRateHz: 5.6,
      };
    case 'voice_lead_solo':
      return {
        preset,
        waveId: 'snesVoiceLead',
        subWaveId: 'snesChoir',
        baseAmp: 0.18,
        attackSec: 0.016,
        decaySec: 0.18,
        sustainLevel: 0.84,
        releaseSec: 0.12,
        filterMult: 5.0,
        filterMinHz: 580,
        filterMaxHz: 7000,
        filterQ: 1.85,
        filterDecayMult: 0.72,
        detuneCents: 9,
        subMix: 0.44,
        subOctaveMult: 1,
        echoSend: 0.68,
        chorusSend: 0.66,
        stereoWidth: 0.56,
        formantHz: 980,
        vibratoDepthCents: 12,
        vibratoDelaySec: 0.07,
        vibratoRateHz: 5.5,
      };
    case 'sweep_pad_64bit':
      return {
        preset,
        waveId: 'snesWarmPad',
        subWaveId: 'snesSupersaw',
        baseAmp: 0.15,
        attackSec: 0.07,
        decaySec: 0.34,
        sustainLevel: 0.86,
        releaseSec: 0.25,
        filterMult: 5.8,
        filterMinHz: 460,
        filterMaxHz: 8600,
        filterQ: 1.45,
        filterDecayMult: 0.62,
        detuneCents: 14,
        subMix: 0.52,
        subOctaveMult: 2,
        echoSend: 0.84,
        chorusSend: 0.9,
        stereoWidth: 0.86,
        harmonicFifthMix: 0.22,
        vibratoDepthCents: 9,
        vibratoDelaySec: 0.12,
        vibratoRateHz: 4.9,
      };
    case 'koto_japanese_64bit':
      return {
        preset,
        waveId: 'snesKoto',
        subWaveId: 'snesHarpsi',
        baseAmp: 0.19,
        attackSec: 0.002,
        decaySec: 0.32,
        sustainLevel: 0.2,
        releaseSec: 0.09,
        filterMult: 6.8,
        filterMinHz: 560,
        filterMaxHz: 9200,
        filterQ: 1.75,
        filterDecayMult: 0.36,
        detuneCents: 4,
        subMix: 0.26,
        subOctaveMult: 1,
        echoSend: 0.62,
        chorusSend: 0.36,
        stereoWidth: 0.36,
        attackClickAmp: 0.072,
        attackClickHz: 3800,
        pitchScoopCents: -20,
        vibratoDepthCents: 6,
        vibratoDelaySec: 0.1,
        vibratoRateHz: 5.6,
      };
    case 'taiko_melodic_drum':
      return {
        preset,
        waveId: 'snesBass',
        subWaveId: 'snesMarimba',
        baseAmp: 0.28,
        attackSec: 0.003,
        decaySec: 0.28,
        sustainLevel: 0.18,
        releaseSec: 0.07,
        filterMult: 3.4,
        filterMinHz: 150,
        filterMaxHz: 1650,
        filterQ: 1.35,
        filterDecayMult: 0.3,
        detuneCents: 0,
        subMix: 0.22,
        subOctaveMult: 1,
        echoSend: 0.44,
        subWeight: 0.32,
        pitchDropRatio: 1.48,
        pitchDropSec: 0.07,
        attackClickAmp: 0.085,
        attackClickHz: 920,
        vibratoDepthCents: 0,
        vibratoDelaySec: 0.2,
        vibratoRateHz: 5,
      };
    case 'baritone_sax_fullhd':
      return {
        preset,
        waveId: 'snesReed',
        subWaveId: 'snesAltoSax',
        baseAmp: 0.21,
        attackSec: 0.015,
        decaySec: 0.16,
        sustainLevel: 0.86,
        releaseSec: 0.08,
        filterMult: 4.5,
        filterMinHz: 340,
        filterMaxHz: 5600,
        filterQ: 1.55,
        filterDecayMult: 0.68,
        detuneCents: 5,
        subMix: 0.42,
        subOctaveMult: 1,
        echoSend: 0.54,
        chorusSend: 0.44,
        stereoWidth: 0.42,
        subWeight: 0.24,
        formantHz: 780,
        bodyResonanceHz: 260,
        bodyResonanceGainDb: 3.4,
        airSparkleDb: 2.2,
        breathNoiseAmp: 0.042,
        vibratoDepthCents: 10,
        vibratoDelaySec: 0.1,
        vibratoRateHz: 5.3,
      };
    case 'recorder_wood_fullhd':
      return {
        preset,
        waveId: 'snesConcertFlute',
        subWaveId: 'snesOcarinaTime',
        baseAmp: 0.21,
        attackSec: 0.014,
        decaySec: 0.12,
        sustainLevel: 0.88,
        releaseSec: 0.08,
        filterMult: 4.8,
        filterMinHz: 680,
        filterMaxHz: 7200,
        filterQ: 0.72,
        filterDecayMult: 0.84,
        detuneCents: 3,
        subMix: 0.24,
        subOctaveMult: 1,
        echoSend: 0.66,
        chorusSend: 0.36,
        stereoWidth: 0.34,
        bodyResonanceHz: 1120,
        bodyResonanceGainDb: 2.4,
        airSparkleDb: 2.8,
        breathNoiseAmp: 0.048,
        vibratoDepthCents: 10,
        vibratoDelaySec: 0.09,
        vibratoRateHz: 5.5,
      };
    case 'bottle_chime_fullhd':
      return {
        preset,
        waveId: 'snesOcarinaTime',
        subWaveId: 'snesStudioHarp',
        baseAmp: 0.21,
        attackSec: 0.016,
        decaySec: 0.28,
        sustainLevel: 0.72,
        releaseSec: 0.16,
        filterMult: 5.2,
        filterMinHz: 520,
        filterMaxHz: 6400,
        filterQ: 2.4,
        filterDecayMult: 0.68,
        detuneCents: 3,
        subMix: 0.22,
        subOctaveMult: 2,
        echoSend: 0.76,
        chorusSend: 0.48,
        stereoWidth: 0.44,
        airSparkleDb: 3.0,
        breathNoiseAmp: 0.068,
        vibratoDepthCents: 11,
        vibratoDelaySec: 0.09,
        vibratoRateHz: 5.1,
      };
    case 'shakuhachi_zen_fullhd':
      return {
        preset,
        waveId: 'snesConcertFlute',
        subWaveId: 'snesReed',
        baseAmp: 0.2,
        attackSec: 0.024,
        decaySec: 0.2,
        sustainLevel: 0.84,
        releaseSec: 0.14,
        filterMult: 5.1,
        filterMinHz: 540,
        filterMaxHz: 7000,
        filterQ: 1.35,
        filterDecayMult: 0.76,
        detuneCents: 4,
        subMix: 0.28,
        subOctaveMult: 1,
        echoSend: 0.78,
        chorusSend: 0.46,
        stereoWidth: 0.48,
        pitchScoopCents: -28,
        bodyResonanceHz: 940,
        bodyResonanceGainDb: 2.8,
        airSparkleDb: 3.2,
        breathNoiseAmp: 0.082,
        vibratoDepthCents: 13,
        vibratoDelaySec: 0.07,
        vibratoRateHz: 5.4,
      };
    case 'whistle_lyric_fullhd':
      return {
        preset,
        waveId: 'snesOcarinaTime',
        subWaveId: 'snesConcertFlute',
        baseAmp: 0.2,
        attackSec: 0.015,
        decaySec: 0.14,
        sustainLevel: 0.88,
        releaseSec: 0.11,
        filterMult: 4.8,
        filterMinHz: 720,
        filterMaxHz: 7400,
        filterQ: 0.8,
        filterDecayMult: 0.86,
        detuneCents: 3,
        subMix: 0.22,
        subOctaveMult: 2,
        echoSend: 0.7,
        chorusSend: 0.42,
        stereoWidth: 0.4,
        airSparkleDb: 2.6,
        breathNoiseAmp: 0.045,
        vibratoDepthCents: 14,
        vibratoDelaySec: 0.06,
        vibratoRateHz: 5.9,
      };
    case 'chiff_crystal_fullhd':
      return {
        preset,
        waveId: 'snesSuperLeadHD',
        subWaveId: 'snesRhodesMk1',
        baseAmp: 0.18,
        attackSec: 0.004,
        decaySec: 0.18,
        sustainLevel: 0.78,
        releaseSec: 0.1,
        filterMult: 6.2,
        filterMinHz: 600,
        filterMaxHz: 9600,
        filterQ: 1.45,
        filterDecayMult: 0.62,
        detuneCents: 8,
        subMix: 0.42,
        subOctaveMult: 2,
        echoSend: 0.6,
        chorusSend: 0.58,
        stereoWidth: 0.54,
        airSparkleDb: 3.4,
        sympatheticOvertones: 0.22,
        fmRatio: 3.0,
        fmIndexHz: 320,
        fmDecaySec: 0.09,
        vibratoDepthCents: 10,
        vibratoDelaySec: 0.09,
        vibratoRateHz: 5.7,
      };
    case 'bass_lead_fullhd':
      return {
        preset,
        waveId: 'snesSuperLeadHD',
        subWaveId: 'snesPrecisionBass',
        baseAmp: 0.21,
        attackSec: 0.004,
        decaySec: 0.2,
        sustainLevel: 0.82,
        releaseSec: 0.09,
        filterMult: 5.8,
        filterMinHz: 380,
        filterMaxHz: 8600,
        filterQ: 1.75,
        filterDecayMult: 0.56,
        detuneCents: 9,
        subMix: 0.56,
        subOctaveMult: 1,
        echoSend: 0.52,
        chorusSend: 0.54,
        stereoWidth: 0.5,
        subWeight: 0.34,
        harmonicFifthMix: 0.2,
        airSparkleDb: 2.8,
        vibratoDepthCents: 8,
        vibratoDelaySec: 0.1,
        vibratoRateHz: 5.5,
      };
    case 'choir_halo_fullhd':
      return {
        preset,
        waveId: 'snesAngelChoir',
        subWaveId: 'snesCinemaPadHD',
        baseAmp: 0.15,
        attackSec: 0.052,
        decaySec: 0.26,
        sustainLevel: 0.88,
        releaseSec: 0.24,
        filterMult: 4.8,
        filterMinHz: 540,
        filterMaxHz: 6800,
        filterQ: 1.65,
        filterDecayMult: 0.88,
        detuneCents: 12,
        subMix: 0.54,
        subOctaveMult: 1,
        echoSend: 0.84,
        chorusSend: 0.92,
        stereoWidth: 0.84,
        formantHz: 960,
        airSparkleDb: 3.4,
        sympatheticOvertones: 0.24,
        vibratoDepthCents: 11,
        vibratoDelaySec: 0.09,
        vibratoRateHz: 5.1,
      };
    case 'metallic_halo_fullhd':
      return {
        preset,
        waveId: 'snesCinemaPadHD',
        subWaveId: 'snesStudioHarp',
        baseAmp: 0.16,
        attackSec: 0.04,
        decaySec: 0.36,
        sustainLevel: 0.82,
        releaseSec: 0.24,
        filterMult: 6.4,
        filterMinHz: 640,
        filterMaxHz: 9800,
        filterQ: 1.45,
        filterDecayMult: 0.62,
        detuneCents: 11,
        subMix: 0.44,
        subOctaveMult: 2,
        echoSend: 0.84,
        chorusSend: 0.88,
        stereoWidth: 0.82,
        airSparkleDb: 3.8,
        sympatheticOvertones: 0.28,
        fmRatio: 5.01,
        fmIndexHz: 290,
        fmDecaySec: 0.18,
        vibratoDepthCents: 8,
        vibratoDelaySec: 0.1,
        vibratoRateHz: 5.0,
      };
    case 'sweep_cinema_fullhd':
      return {
        preset,
        waveId: 'snesCinemaPadHD',
        subWaveId: 'snesViennaStrings',
        baseAmp: 0.15,
        attackSec: 0.068,
        decaySec: 0.34,
        sustainLevel: 0.88,
        releaseSec: 0.26,
        filterMult: 6.2,
        filterMinHz: 480,
        filterMaxHz: 9400,
        filterQ: 1.4,
        filterDecayMult: 0.7,
        detuneCents: 14,
        subMix: 0.56,
        subOctaveMult: 2,
        echoSend: 0.86,
        chorusSend: 0.92,
        stereoWidth: 0.88,
        harmonicFifthMix: 0.24,
        airSparkleDb: 3.6,
        vibratoDepthCents: 10,
        vibratoDelaySec: 0.11,
        vibratoRateHz: 4.9,
      };
    case 'soundtrack_fullhd':
      return {
        preset,
        waveId: 'snesViennaStrings',
        subWaveId: 'snesCinemaPadHD',
        baseAmp: 0.16,
        attackSec: 0.028,
        decaySec: 0.32,
        sustainLevel: 0.82,
        releaseSec: 0.22,
        filterMult: 6.2,
        filterMinHz: 540,
        filterMaxHz: 9200,
        filterQ: 1.2,
        filterDecayMult: 0.64,
        detuneCents: 12,
        subMix: 0.52,
        subOctaveMult: 2,
        echoSend: 0.82,
        chorusSend: 0.86,
        stereoWidth: 0.8,
        airSparkleDb: 3.4,
        sympatheticOvertones: 0.25,
        vibratoDepthCents: 9,
        vibratoDelaySec: 0.09,
        vibratoRateHz: 5.2,
      };
    case 'atmosphere_hd_fullhd':
      return {
        preset,
        waveId: 'snesStudioHarp',
        subWaveId: 'snesCinemaPadHD',
        baseAmp: 0.17,
        attackSec: 0.012,
        decaySec: 0.44,
        sustainLevel: 0.58,
        releaseSec: 0.22,
        filterMult: 6.8,
        filterMinHz: 680,
        filterMaxHz: 10400,
        filterQ: 1.15,
        filterDecayMult: 0.56,
        detuneCents: 9,
        subMix: 0.44,
        subOctaveMult: 2,
        echoSend: 0.86,
        chorusSend: 0.84,
        stereoWidth: 0.78,
        airSparkleDb: 4.0,
        fmRatio: 4.0,
        fmIndexHz: 410,
        fmDecaySec: 0.16,
        fmShimmerRatio: 8.01,
        fmShimmerIndexHz: 190,
        vibratoDepthCents: 7,
        vibratoDelaySec: 0.12,
        vibratoRateHz: 5.0,
      };
    case 'brightness_bell_fullhd':
      return {
        preset,
        waveId: 'snesSteinwayD',
        subWaveId: 'snesStudioHarp',
        baseAmp: 0.19,
        attackSec: 0.003,
        decaySec: 0.48,
        sustainLevel: 0.42,
        releaseSec: 0.18,
        filterMult: 7.8,
        filterMinHz: 780,
        filterMaxHz: 11200,
        filterQ: 0.9,
        filterDecayMult: 0.58,
        detuneCents: 5,
        subMix: 0.38,
        subOctaveMult: 2,
        echoSend: 0.8,
        chorusSend: 0.74,
        stereoWidth: 0.64,
        airSparkleDb: 4.2,
        sympatheticOvertones: 0.3,
        fmRatio: 6.0,
        fmIndexHz: 520,
        fmDecaySec: 0.14,
        vibratoDepthCents: 4,
        vibratoDelaySec: 0.14,
        vibratoRateHz: 5.4,
      };
    case 'goblins_synth_fullhd':
      return {
        preset,
        waveId: 'snesAngelChoir',
        subWaveId: 'snesSuperLeadHD',
        baseAmp: 0.16,
        attackSec: 0.036,
        decaySec: 0.38,
        sustainLevel: 0.74,
        releaseSec: 0.24,
        filterMult: 5.6,
        filterMinHz: 480,
        filterMaxHz: 8400,
        filterQ: 1.5,
        filterDecayMult: 0.62,
        detuneCents: 13,
        subMix: 0.48,
        subOctaveMult: 2,
        echoSend: 0.88,
        chorusSend: 0.84,
        stereoWidth: 0.82,
        airSparkleDb: 3.2,
        vibratoDepthCents: 10,
        vibratoDelaySec: 0.08,
        vibratoRateHz: 5.0,
      };
    case 'shamisen_master_fullhd':
      return {
        preset,
        waveId: 'snesShamisenHD',
        subWaveId: 'snesKoto',
        baseAmp: 0.2,
        attackSec: 0.002,
        decaySec: 0.26,
        sustainLevel: 0.18,
        releaseSec: 0.07,
        filterMult: 7.0,
        filterMinHz: 620,
        filterMaxHz: 9800,
        filterQ: 1.95,
        filterDecayMult: 0.34,
        detuneCents: 4,
        subMix: 0.24,
        subOctaveMult: 1,
        echoSend: 0.56,
        chorusSend: 0.32,
        stereoWidth: 0.36,
        bodyResonanceHz: 680,
        bodyResonanceGainDb: 3.2,
        airSparkleDb: 3.0,
        attackClickAmp: 0.088,
        attackClickHz: 4100,
        vibratoDepthCents: 5,
        vibratoDelaySec: 0.12,
        vibratoRateHz: 5.6,
      };
    case 'fiddle_concert_fullhd':
      return {
        preset,
        waveId: 'snesViennaStrings',
        subWaveId: 'snesSoloViolin',
        baseAmp: 0.18,
        attackSec: 0.018,
        decaySec: 0.16,
        sustainLevel: 0.86,
        releaseSec: 0.12,
        filterMult: 5.8,
        filterMinHz: 600,
        filterMaxHz: 8400,
        filterQ: 1.2,
        filterDecayMult: 0.8,
        detuneCents: 7,
        subMix: 0.38,
        subOctaveMult: 1,
        echoSend: 0.62,
        chorusSend: 0.54,
        stereoWidth: 0.48,
        formantHz: 1420,
        bodyResonanceHz: 440,
        bodyResonanceGainDb: 2.8,
        airSparkleDb: 3.2,
        pitchScoopCents: -16,
        vibratoDepthCents: 13,
        vibratoDelaySec: 0.07,
        vibratoRateHz: 6.0,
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
  private harmonicCount: 48 | 128 | 256 | 512;

  constructor(ctx: AudioContext, harmonicCount: 48 | 128 | 256 | 512 = 48) {
    this.ctx = ctx;
    this.harmonicCount = harmonicCount;
  }

  public getHarmonicCount(): number {
    return this.harmonicCount;
  }

  public getWave(id: SnesWavetableId): PeriodicWave | null {
    const existing = this.waves.get(id);
    if (existing) return existing;
    if (typeof this.ctx.createPeriodicWave !== 'function') return null;

    const harmonicCount = this.harmonicCount;
    // 128-bit emulated quad-precision (Knuth Two-Sum Double-Double accumulation in Float64)
    // eliminates quantization floor & Gibbs ringing across up to 512 Full HD harmonics
    const realHi = new Float64Array(harmonicCount + 1);
    const realLo = new Float64Array(harmonicCount + 1);
    const imagHi = new Float64Array(harmonicCount + 1);
    const imagLo = new Float64Array(harmonicCount + 1);
    const addQuad = (hiArr: Float64Array, loArr: Float64Array, idx: number, val: number) => {
      const a = hiArr[idx];
      const s = a + val;
      const v = s - a;
      const err = (a - (s - v)) + (val - v);
      hiArr[idx] = s;
      loArr[idx] += err;
    };
    const imag = new Proxy({} as Record<number, number>, {
      get(_target, prop) {
        const idx = Number(prop);
        return idx >= 0 && idx <= harmonicCount ? imagHi[idx] + imagLo[idx] : 0;
      },
      set(_target, prop, value: number) {
        const idx = Number(prop);
        if (idx >= 0 && idx <= harmonicCount && Number.isFinite(value)) {
          addQuad(imagHi, imagLo, idx, value);
        }
        return true;
      },
    });
    const real = new Proxy({} as Record<number, number>, {
      get(_target, prop) {
        const idx = Number(prop);
        return idx >= 0 && idx <= harmonicCount ? realHi[idx] + realLo[idx] : 0;
      },
      set(_target, prop, value: number) {
        const idx = Number(prop);
        if (idx >= 0 && idx <= harmonicCount && Number.isFinite(value)) {
          addQuad(realHi, realLo, idx, value);
        }
        return true;
      },
    });

    // Smooth Blackman-Harris + Lanczos + Gaussian anti-alias roll-off across 48, 128, 256, or 512 harmonics
    const gauss = (k: number, strength = 0.0017) => {
      const scaleFactor =
        harmonicCount >= 512
          ? 0.036
          : harmonicCount >= 256
          ? 0.14
          : harmonicCount > 48
          ? 0.42
          : 1.0;
      const scaled = strength * scaleFactor;
      const sigma = k / (harmonicCount + 1);
      const lanczos = sigma > 0 ? Math.sin(Math.PI * sigma) / (Math.PI * sigma) : 1;
      return Math.exp(-scaled * k * k) * (harmonicCount > 48 ? Math.max(0.14, lanczos) : 1);
    };
    const partialLimit = (legacyMax: number) =>
      harmonicCount >= 512
        ? Math.min(harmonicCount, Math.round(legacyMax * 8.5))
        : harmonicCount >= 256
        ? Math.min(harmonicCount, Math.round(legacyMax * 4.2))
        : harmonicCount > 48
        ? Math.min(harmonicCount, Math.round(legacyMax * 2.2))
        : legacyMax;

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
      case 'snesMarimba':
        imag[1] = 1.0;
        imag[4] = 0.42;
        imag[9] = 0.18;
        imag[10] = 0.12;
        break;
      case 'snesAccordion':
        for (let k = 1; k <= 34; k++) {
          const musette = k % 2 === 1 ? 1.15 : 0.78;
          imag[k] = (musette / Math.pow(k, 0.94)) * gauss(k, 0.002);
        }
        break;
      case 'snesSoloViolin':
        for (let k = 1; k <= 40; k++) {
          const bowPeak = k >= 4 && k <= 10 ? 1.35 : 0.95;
          imag[k] = (bowPeak / Math.pow(k, 0.96)) * gauss(k, 0.0019);
        }
        break;
      case 'snesCello':
        for (let k = 1; k <= 30; k++) {
          const body = k <= 4 ? 1.25 : 0.75;
          imag[k] = (body / Math.pow(k, 1.12)) * gauss(k, 0.0036);
        }
        break;
      case 'snesTrumpet':
        for (let k = 1; k <= 36; k++) {
          const flare = k >= 3 && k <= 9 ? 1.55 : 0.95;
          imag[k] = (flare / Math.pow(k, 0.78)) * gauss(k, 0.0022);
        }
        break;
      case 'snesClarinet':
        for (let k = 1; k <= 32; k++) {
          const hollow = k % 2 === 1 ? 1.0 : 0.16;
          imag[k] = (hollow / Math.pow(k, 1.08)) * gauss(k, 0.0024);
        }
        break;
      case 'snesWarmPad':
        for (let k = 1; k <= 24; k++) {
          imag[k] = (1 / Math.pow(k, 1.28)) * gauss(k, 0.0045);
        }
        break;
      case 'snesSitar':
        for (let k = 1; k <= 44; k++) {
          const jowari = k >= 5 && k <= 15 ? 1.52 : 0.92;
          imag[k] = (jowari / Math.pow(k, 0.84)) * gauss(k, 0.0012);
        }
        break;
      case 'snesBrightPiano':
        for (let k = 1; k <= 44; k++) {
          const chime = k >= 2 && k <= 8 ? 1.24 : 1.0;
          imag[k] = (chime / Math.pow(k, 1.08)) * gauss(k, 0.0016);
        }
        break;
      case 'snesPipeOrgan': {
        const pipes: Record<number, number> = {
          1: 1.0, 2: 0.92, 3: 0.64, 4: 0.86, 5: 0.34, 6: 0.56, 8: 0.62, 10: 0.28, 12: 0.36, 16: 0.26, 24: 0.14,
        };
        for (const [kStr, amp] of Object.entries(pipes)) {
          imag[Number(kStr)] = amp;
        }
        break;
      }
      case 'snesDistGuitar':
        for (let k = 1; k <= 48; k++) {
          const crunch = k % 2 === 1 ? 1.32 : 0.78;
          imag[k] = (crunch / Math.pow(k, 0.72)) * gauss(k, 0.0011);
        }
        break;
      case 'snesTrombone':
        for (let k = 1; k <= 34; k++) {
          const warm = k >= 2 && k <= 6 ? 1.48 : 0.88;
          imag[k] = (warm / Math.pow(k, 0.92)) * gauss(k, 0.0026);
        }
        break;
      case 'snesFrenchHorn':
        for (let k = 1; k <= 28; k++) {
          const noble = k <= 4 ? 1.38 : 0.72;
          imag[k] = (noble / Math.pow(k, 1.14)) * gauss(k, 0.0034);
        }
        break;
      case 'snesAcidBass':
        for (let k = 1; k <= 42; k++) {
          const squelch = k >= 4 && k <= 12 ? 1.62 : 1.0;
          imag[k] = (squelch / Math.pow(k, 0.79)) * gauss(k, 0.0015);
        }
        break;
      case 'snesSupersaw':
        for (let k = 1; k <= 48; k++) {
          const shimmer = 1 + 0.18 * Math.sin(k * 0.8);
          imag[k] = (shimmer / Math.pow(k, 0.86)) * gauss(k, 0.0014);
        }
        break;
      case 'snesKalimba':
        imag[1] = 1.0;
        imag[2] = 0.24;
        imag[4] = 0.46;
        imag[6] = 0.16;
        imag[9] = 0.14;
        break;
      case 'snesClavinet':
        for (let k = 1; k <= partialLimit(46); k++) {
          const bite = k >= 3 && k <= 14 ? 1.48 : 0.92;
          imag[k] = (bite / Math.pow(k, 0.76)) * gauss(k, 0.0011);
        }
        break;
      case 'snesPercOrgan': {
        const pipes: Record<number, number> = {
          1: 1.0, 2: 0.86, 3: 0.74, 4: 0.64, 6: 0.42, 8: 0.38, 12: 0.22,
        };
        for (const [kStr, amp] of Object.entries(pipes)) {
          imag[Number(kStr)] = amp;
        }
        break;
      }
      case 'snesJazzGuitar':
        for (let k = 1; k <= partialLimit(28); k++) {
          const mellow = k <= 4 ? 1.32 : 0.78;
          imag[k] = (mellow / Math.pow(k, 1.24)) * gauss(k, 0.0032);
        }
        break;
      case 'snesContrabass':
        for (let k = 1; k <= partialLimit(26); k++) {
          const deep = k <= 3 ? 1.44 : 0.68;
          imag[k] = (deep / Math.pow(k, 1.2)) * gauss(k, 0.004);
        }
        break;
      case 'snesSynthStrings':
        for (let k = 1; k <= partialLimit(44); k++) {
          const air = 1 + 0.14 * Math.cos(k * 0.55);
          imag[k] = (air / Math.pow(k, 0.96)) * gauss(k, 0.0018);
        }
        break;
      case 'snesAltoSax':
        for (let k = 1; k <= partialLimit(38); k++) {
          const formant = k >= 2 && k <= 8 ? 1.42 : 0.84;
          imag[k] = (formant / Math.pow(k, 0.9)) * gauss(k, 0.002);
        }
        break;
      case 'snesBowedGlass':
        imag[1] = 1.0;
        imag[2] = 0.45;
        imag[3] = 0.28;
        imag[5] = 0.22;
        imag[7] = 0.16;
        imag[11] = 0.11;
        break;
      case 'snesLeadWire':
        for (let k = 1; k <= partialLimit(48); k++) {
          const edge = k % 2 === 1 ? 1.26 : 0.88;
          imag[k] = (edge / Math.pow(k, 0.82)) * gauss(k, 0.0012);
        }
        break;
      case 'snesCp80':
        for (let k = 1; k <= partialLimit(48); k++) {
          const bell = k >= 2 && k <= 10 ? 1.32 : 0.94;
          imag[k] = (bell / Math.pow(k, 1.04)) * gauss(k, 0.0015);
        }
        break;
      case 'snesHammondB3': {
        const bars: Record<number, number> = {
          1: 1.0, 2: 0.88, 3: 0.72, 4: 0.76, 6: 0.48, 8: 0.52, 10: 0.28, 12: 0.24, 16: 0.16,
        };
        for (const [kStr, amp] of Object.entries(bars)) {
          imag[Number(kStr)] = amp;
        }
        break;
      }
      case 'snesSlapSynth':
        for (let k = 1; k <= partialLimit(44); k++) {
          const pop = k >= 3 && k <= 12 ? 1.54 : 0.92;
          imag[k] = (pop / Math.pow(k, 0.78)) * gauss(k, 0.0013);
        }
        break;
      case 'snesChamberViola':
        for (let k = 1; k <= partialLimit(36); k++) {
          const resonance = k >= 3 && k <= 7 ? 1.42 : 0.86;
          imag[k] = (resonance / Math.pow(k, 1.05)) * gauss(k, 0.0024);
        }
        break;
      case 'snesMutedTrumpet':
        for (let k = 1; k <= partialLimit(42); k++) {
          const harmon = k >= 5 && k <= 14 ? 1.66 : 0.72;
          imag[k] = (harmon / Math.pow(k, 0.88)) * gauss(k, 0.0017);
        }
        break;
      case 'snesSopranoSax':
        for (let k = 1; k <= partialLimit(42); k++) {
          const reed = k >= 2 && k <= 9 ? 1.46 : 0.9;
          imag[k] = (reed / Math.pow(k, 0.88)) * gauss(k, 0.0018);
        }
        break;
      case 'snesVoiceLead': {
        const formants: Record<number, number> = {
          1: 1.0, 2: 0.76, 3: 0.58, 4: 0.64, 5: 0.42, 7: 0.3, 9: 0.22, 11: 0.14, 13: 0.09,
        };
        for (const [kStr, amp] of Object.entries(formants)) {
          imag[Number(kStr)] = amp;
        }
        break;
      }
      case 'snesKoto':
        for (let k = 1; k <= partialLimit(48); k++) {
          const silk = (k % 2 === 1 ? 1.28 : 0.86) * (k >= 4 && k <= 14 ? 1.26 : 1.0);
          imag[k] = (silk / Math.pow(k, 0.84)) * gauss(k, 0.0011);
        }
        break;
      case 'snesSteinwayD':
        for (let k = 1; k <= partialLimit(48); k++) {
          const soundboard = k <= 4 ? 1.28 : k >= 6 && k <= 14 ? 1.16 : 0.96;
          imag[k] = (soundboard / Math.pow(k, 1.08)) * gauss(k, 0.0012);
          if (k <= 24) real[k] = (0.08 / Math.pow(k, 1.3)) * gauss(k, 0.0015);
        }
        break;
      case 'snesRhodesMk1':
        for (let k = 1; k <= partialLimit(42); k++) {
          const tine = k <= 2 ? 1.15 : k >= 5 && k <= 9 ? 1.22 : 0.68;
          imag[k] = (tine / Math.pow(k, 1.24)) * gauss(k, 0.0019);
        }
        break;
      case 'snesHarpsichordHD':
        for (let k = 1; k <= partialLimit(48); k++) {
          const quill = (k % 2 === 0 ? 0.86 : 1.12) * (k >= 4 && k <= 18 ? 1.24 : 1.0);
          imag[k] = (quill / Math.pow(k, 0.78)) * gauss(k, 0.0009);
        }
        break;
      case 'snesMarimbaConcert':
        imag[1] = 1.0;
        imag[4] = 0.38;
        imag[9.99 | 0] = 0.16;
        imag[10] = 0.14;
        for (let k = 2; k <= Math.min(24, partialLimit(20)); k++) {
          if (k !== 4 && k !== 9 && k !== 10) {
            imag[k] = (0.04 / Math.pow(k, 1.4)) * gauss(k, 0.0024);
          }
        }
        break;
      case 'snesNylonConcert':
        for (let k = 1; k <= partialLimit(40); k++) {
          const fingerPluck = Math.sin(k * Math.PI * 0.24) * (k <= 5 ? 1.18 : 0.92);
          imag[k] = (fingerPluck / Math.pow(k, 1.16)) * gauss(k, 0.0018);
        }
        break;
      case 'snesStratClean':
        for (let k = 1; k <= partialLimit(46); k++) {
          const glass = (k >= 3 && k <= 9 ? 1.38 : 0.94) * Math.sin(k * Math.PI * 0.28);
          imag[k] = (glass / Math.pow(k, 0.98)) * gauss(k, 0.0014);
        }
        break;
      case 'snesPrecisionBass':
        for (let k = 1; k <= partialLimit(28); k++) {
          const pCoil = k <= 3 ? 1.36 : k === 4 || k === 5 ? 0.88 : 0.54;
          imag[k] = (pCoil / Math.pow(k, 1.32)) * gauss(k, 0.0028);
        }
        break;
      case 'snesViennaStrings':
        for (let k = 1; k <= partialLimit(48); k++) {
          const rosin = k <= 6 ? 1.12 : k >= 8 && k <= 16 ? 1.06 : 0.88;
          imag[k] = (rosin / Math.pow(k, 0.98)) * gauss(k, 0.0016);
          if (k <= 32) real[k] = (0.06 / Math.pow(k, 1.2)) * gauss(k, 0.0018);
        }
        break;
      case 'snesStudioHarp':
        for (let k = 1; k <= partialLimit(44); k++) {
          const gut = Math.sin(k * Math.PI * 0.19) * (k <= 6 ? 1.16 : 0.9);
          imag[k] = (gut / Math.pow(k, 1.18)) * gauss(k, 0.0016);
        }
        break;
      case 'snesAngelChoir': {
        const angelic: Record<number, number> = {
          1: 1.0, 2: 0.78, 3: 0.56, 4: 0.62, 5: 0.44, 6: 0.34, 8: 0.28, 10: 0.2, 12: 0.14, 16: 0.09,
        };
        for (const [kStr, amp] of Object.entries(angelic)) {
          imag[Number(kStr)] = amp;
        }
        for (let k = 7; k <= partialLimit(36); k++) {
          if (!angelic[k]) imag[k] = (0.08 / Math.pow(k, 1.45)) * gauss(k, 0.002);
        }
        break;
      }
      case 'snesRoyalBrass':
        for (let k = 1; k <= partialLimit(48); k++) {
          const bellFlare = k >= 2 && k <= 11 ? 1.52 : 0.92;
          imag[k] = (bellFlare / Math.pow(k, 0.82)) * gauss(k, 0.0014);
        }
        break;
      case 'snesConcertFlute':
        for (let k = 1; k <= partialLimit(24); k++) {
          const silver = k === 1 ? 1.0 : k === 2 ? 0.38 : k === 3 ? 0.19 : 0.11 / Math.pow(k - 2, 1.25);
          imag[k] = silver * gauss(k, 0.0022);
        }
        break;
      case 'snesSuperLeadHD':
        for (let k = 1; k <= partialLimit(48); k++) {
          const unison = 1 + 0.22 * Math.sin(k * 0.68) + 0.12 * Math.cos(k * 1.15);
          imag[k] = (unison / Math.pow(k, 0.82)) * gauss(k, 0.0011);
        }
        break;
      case 'snesCinemaPadHD':
        for (let k = 1; k <= partialLimit(46); k++) {
          const lush = (k <= 4 ? 1.18 : 1 + 0.16 * Math.sin(k * 0.45));
          imag[k] = (lush / Math.pow(k, 1.08)) * gauss(k, 0.0017);
        }
        break;
      case 'snesOcarinaTime':
        imag[1] = 1.0;
        imag[2] = 0.21;
        imag[3] = 0.075;
        imag[4] = 0.028;
        imag[5] = 0.012;
        break;
      case 'snesShamisenHD':
        for (let k = 1; k <= partialLimit(48); k++) {
          const sawari = (k % 2 === 1 ? 1.38 : 0.84) * (k >= 5 && k <= 16 ? 1.34 : 1.0);
          imag[k] = (sawari / Math.pow(k, 0.79)) * gauss(k, 0.001);
        }
        break;
    }

    try {
      const real32 = new Float32Array(realHi.length);
      const imag32 = new Float32Array(imagHi.length);
      for (let i = 0; i < realHi.length; i++) {
        real32[i] = realHi[i] + realLo[i];
        imag32[i] = imagHi[i] + imagLo[i];
      }
      const wave = this.ctx.createPeriodicWave(real32, imag32, { disableNormalization: false });
      this.waves.set(id, wave);
      return wave;
    } catch {
      return null;
    }
  }
}

export function createSnesSoftClipCurve(samples = 8192, drive = 1.55): Float32Array<ArrayBuffer> {
  const workHi = new Float64Array(samples);
  const workLo = new Float64Array(samples);
  const norm = Math.tanh(drive);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    // 128-bit emulated quad-precision (Double-Double) asymmetric studio tube + tape warmth curve
    const base = Math.tanh(x * drive) / norm;
    const harmonicWarmth = 0.014 * (x * x - 0.3333333333333333) * (1 - x * x);
    const sum = base + harmonicWarmth;
    const v = sum - base;
    workHi[i] = sum;
    workLo[i] = (base - (sum - v)) + (harmonicWarmth - v);
  }
  const buffer = new ArrayBuffer(samples * Float32Array.BYTES_PER_ELEMENT);
  const curve = new Float32Array(buffer);
  for (let i = 0; i < samples; i++) {
    const val = workHi[i] + workLo[i];
    curve[i] = Math.max(-1, Math.min(1, val));
  }
  return curve;
}

export interface SnesDspBusNodes {
  dryInput: GainNode;
  echoSendInput: GainNode;
  chorusSendInput: GainNode;
  setEchoMode: (mode: SnesEchoMode) => void;
  setUltraChorusEnabled: (enabled: boolean) => void;
  setSynthProfile: (profile: SnesSynthProfile) => void;
  getSynthProfile: () => SnesSynthProfile;
}

function clampBiquadFrequency(ctx: AudioContext, freqHz: number): number {
  const sampleRate =
    typeof ctx.sampleRate === 'number' && Number.isFinite(ctx.sampleRate) && ctx.sampleRate > 0
      ? ctx.sampleRate
      : 44100;
  const maxSafeHz = Math.max(18000, sampleRate * 0.495);
  return Math.max(20, Math.min(freqHz, maxSafeHz));
}

export function buildSnesDspBus(
  ctx: AudioContext,
  musicGain: GainNode,
  initialEchoMode: SnesEchoMode = 'classic',
  initialSynthProfile: SnesSynthProfile = 'workstation_128bit'
): SnesDspBusNodes | null {
  try {
    const now = ctx.currentTime;
    const dryInput = ctx.createGain();
    dryInput.gain.setValueAtTime(1.0, now);

    const echoSendInput = ctx.createGain();
    echoSendInput.gain.setValueAtTime(1.0, now);

    const chorusSendInput = ctx.createGain();
    chorusSendInput.gain.setValueAtTime(1.0, now);

    // 1. 128-Bit Quad-Precision Full HD Mastering Console Chain:
    // 18 Hz Sub-clean HPF -> 60 Hz Sub-Weight -> 140 Hz Analog Body -> 3.2 kHz Full HD Clarity -> 14 kHz Ultra Air -> 24 kHz Anti-Alias LPF -> 8192pt 4x Oversampled Saturator -> Bus Comp -> Brickwall Limiter
    let dryTail: AudioNode = dryInput;
    let subWeightShelf: BiquadFilterNode | null = null;
    let warmShelf: BiquadFilterNode | null = null;
    let presencePeak: BiquadFilterNode | null = null;
    let airShelf: BiquadFilterNode | null = null;
    let gaussianLp: BiquadFilterNode | null = null;
    let saturatorNode: WaveShaperNode | null = null;

    if (typeof ctx.createBiquadFilter === 'function') {
      const subCleanHp = ctx.createBiquadFilter();
      subCleanHp.type = 'highpass';
      subCleanHp.frequency.setValueAtTime(18, now);
      subCleanHp.Q.setValueAtTime(0.7, now);
      dryTail.connect(subCleanHp);
      dryTail = subCleanHp;

      subWeightShelf = ctx.createBiquadFilter();
      subWeightShelf.type = 'lowshelf';
      subWeightShelf.frequency.setValueAtTime(60, now);
      subWeightShelf.gain.setValueAtTime(3.6, now);
      dryTail.connect(subWeightShelf);
      dryTail = subWeightShelf;

      warmShelf = ctx.createBiquadFilter();
      warmShelf.type = 'lowshelf';
      warmShelf.frequency.setValueAtTime(140, now);
      warmShelf.gain.setValueAtTime(2.8, now);
      dryTail.connect(warmShelf);
      dryTail = warmShelf;

      presencePeak = ctx.createBiquadFilter();
      presencePeak.type = 'peaking';
      presencePeak.frequency.setValueAtTime(3250, now);
      presencePeak.Q.setValueAtTime(0.82, now);
      presencePeak.gain.setValueAtTime(3.0, now);
      dryTail.connect(presencePeak);
      dryTail = presencePeak;

      airShelf = ctx.createBiquadFilter();
      airShelf.type = 'highshelf';
      airShelf.frequency.setValueAtTime(14000, now);
      airShelf.gain.setValueAtTime(4.1, now);
      dryTail.connect(airShelf);
      dryTail = airShelf;

      gaussianLp = ctx.createBiquadFilter();
      gaussianLp.type = 'lowpass';
      gaussianLp.frequency.setValueAtTime(clampBiquadFrequency(ctx, 23500), now);
      gaussianLp.Q.setValueAtTime(0.55, now);
      dryTail.connect(gaussianLp);
      dryTail = gaussianLp;
    }

    if (typeof ctx.createWaveShaper === 'function') {
      saturatorNode = ctx.createWaveShaper();
      saturatorNode.curve = createSnesSoftClipCurve(8192, 1.22);
      saturatorNode.oversample = '4x';
      dryTail.connect(saturatorNode);
      dryTail = saturatorNode;
    }

    if (typeof ctx.createDynamicsCompressor === 'function') {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-12.0, now);
      comp.knee.setValueAtTime(12, now);
      comp.ratio.setValueAtTime(3.6, now);
      comp.attack.setValueAtTime(0.0022, now);
      comp.release.setValueAtTime(0.11, now);
      dryTail.connect(comp);
      dryTail = comp;

      const brickwallLimiter = ctx.createDynamicsCompressor();
      brickwallLimiter.threshold.setValueAtTime(-3.2, now);
      brickwallLimiter.knee.setValueAtTime(2.5, now);
      brickwallLimiter.ratio.setValueAtTime(18, now);
      brickwallLimiter.attack.setValueAtTime(0.001, now);
      brickwallLimiter.release.setValueAtTime(0.052, now);
      dryTail.connect(brickwallLimiter);
      dryTail = brickwallLimiter;
    }

    dryTail.connect(musicGain);

    // 1b. 8-Tap Golden-Ratio Stereo Early Reflections Matrix (128-bit Full HD studio hall depth without smearing transients)
    let earlyRefReturnGain: GainNode | null = null;
    if (
      typeof ctx.createDelay === 'function' &&
      typeof ctx.createChannelMerger === 'function'
    ) {
      try {
        const erTap1L = ctx.createDelay(0.12);
        const erTap2R = ctx.createDelay(0.12);
        const erTap3L = ctx.createDelay(0.12);
        const erTap4R = ctx.createDelay(0.12);
        const erTap5L = ctx.createDelay(0.12);
        const erTap6R = ctx.createDelay(0.12);
        const erTap7L = ctx.createDelay(0.12);
        const erTap8R = ctx.createDelay(0.12);
        erTap1L.delayTime.setValueAtTime(0.007, now);
        erTap2R.delayTime.setValueAtTime(0.013, now);
        erTap3L.delayTime.setValueAtTime(0.021, now);
        erTap4R.delayTime.setValueAtTime(0.031, now);
        erTap5L.delayTime.setValueAtTime(0.043, now);
        erTap6R.delayTime.setValueAtTime(0.057, now);
        erTap7L.delayTime.setValueAtTime(0.071, now);
        erTap8R.delayTime.setValueAtTime(0.089, now);

        const erMerger = ctx.createChannelMerger(2);
        earlyRefReturnGain = ctx.createGain();
        earlyRefReturnGain.gain.setValueAtTime(0.24, now);

        dryInput.connect(erTap1L);
        dryInput.connect(erTap2R);
        dryInput.connect(erTap3L);
        dryInput.connect(erTap4R);
        dryInput.connect(erTap5L);
        dryInput.connect(erTap6R);
        dryInput.connect(erTap7L);
        dryInput.connect(erTap8R);
        erTap1L.connect(erMerger, 0, 0);
        erTap2R.connect(erMerger, 0, 1);
        erTap3L.connect(erMerger, 0, 0);
        erTap4R.connect(erMerger, 0, 1);
        erTap5L.connect(erMerger, 0, 0);
        erTap6R.connect(erMerger, 0, 1);
        erTap7L.connect(erMerger, 0, 0);
        erTap8R.connect(erMerger, 0, 1);
        erTap2R.connect(erMerger, 0, 0);
        erTap3L.connect(erMerger, 0, 1);
        erTap7L.connect(erMerger, 0, 1);
        erTap8R.connect(erMerger, 0, 0);

        if (typeof ctx.createBiquadFilter === 'function') {
          const erDamp = ctx.createBiquadFilter();
          erDamp.type = 'lowpass';
          erDamp.frequency.setValueAtTime(8800, now);
          erMerger.connect(erDamp);
          erDamp.connect(earlyRefReturnGain);
        } else {
          erMerger.connect(earlyRefReturnGain);
        }
        earlyRefReturnGain.connect(musicGain);
      } catch {
        // Fallback smoothly in headless mocks
      }
    }

    // 2. Dual-LFO Wide Stereo Chorus Matrix (adds lush ensemble spread on strings/pads/EP/CC93)
    let chorusReturnGain: GainNode | null = null;
    if (
      typeof ctx.createDelay === 'function' &&
      typeof ctx.createChannelMerger === 'function'
    ) {
      try {
        const chorusDelayL = ctx.createDelay(0.08);
        const chorusDelayR = ctx.createDelay(0.08);
        chorusDelayL.delayTime.setValueAtTime(0.013, now);
        chorusDelayR.delayTime.setValueAtTime(0.021, now);

        const chorusMerger = ctx.createChannelMerger(2);
        chorusReturnGain = ctx.createGain();
        chorusReturnGain.gain.setValueAtTime(0.38, now);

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
          lfoR.frequency.setValueAtTime(0.73, now);
          lfoGainL.gain.setValueAtTime(0.0019, now);
          lfoGainR.gain.setValueAtTime(0.0022, now);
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
    let currentMode: SnesEchoMode = initialEchoMode;
    let currentProfile: SnesSynthProfile = initialSynthProfile;

    const syncChorusGain = (mode: SnesEchoMode, profile: SnesSynthProfile) => {
      if (!chorusReturnGain) return;
      const t = ctx.currentTime;
      if (!ultraChorusActive || mode === 'off') {
        chorusReturnGain.gain.setValueAtTime(0, t);
      } else if (profile === 'workstation_128bit') {
        chorusReturnGain.gain.setValueAtTime(0.58, t);
      } else if (profile === 'workstation_64bit') {
        chorusReturnGain.gain.setValueAtTime(0.54, t);
      } else if (profile === 'workstation_32bit' || profile === 'symphonic_ultra' || mode === 'orchestral') {
        chorusReturnGain.gain.setValueAtTime(0.5, t);
      } else if (profile === 'arcade_fm') {
        chorusReturnGain.gain.setValueAtTime(0.24, t);
      } else {
        chorusReturnGain.gain.setValueAtTime(0.38, t);
      }
    };

    const applySynthProfile = (profile: SnesSynthProfile) => {
      currentProfile = profile;
      const t = ctx.currentTime;
      syncChorusGain(currentMode, profile);
      if (warmShelf && presencePeak && airShelf && gaussianLp) {
        if (profile === 'snes_classic') {
          if (subWeightShelf) subWeightShelf.gain.setValueAtTime(1.4, t);
          warmShelf.gain.setValueAtTime(3.6, t);
          presencePeak.gain.setValueAtTime(1.4, t);
          airShelf.gain.setValueAtTime(-1.5, t);
          gaussianLp.frequency.setValueAtTime(clampBiquadFrequency(ctx, 11800), t);
        } else if (profile === 'arcade_fm') {
          if (subWeightShelf) subWeightShelf.gain.setValueAtTime(2.0, t);
          warmShelf.gain.setValueAtTime(2.4, t);
          presencePeak.gain.setValueAtTime(3.4, t);
          airShelf.gain.setValueAtTime(2.6, t);
          gaussianLp.frequency.setValueAtTime(clampBiquadFrequency(ctx, 16200), t);
        } else if (profile === 'symphonic_ultra') {
          if (subWeightShelf) subWeightShelf.gain.setValueAtTime(3.0, t);
          warmShelf.gain.setValueAtTime(3.8, t);
          presencePeak.gain.setValueAtTime(1.8, t);
          airShelf.gain.setValueAtTime(3.2, t);
          gaussianLp.frequency.setValueAtTime(clampBiquadFrequency(ctx, 18800), t);
        } else if (profile === 'workstation_128bit') {
          if (subWeightShelf) subWeightShelf.gain.setValueAtTime(3.7, t);
          warmShelf.gain.setValueAtTime(2.9, t);
          presencePeak.gain.setValueAtTime(3.1, t);
          airShelf.gain.setValueAtTime(4.2, t);
          gaussianLp.frequency.setValueAtTime(clampBiquadFrequency(ctx, 23800), t);
        } else if (profile === 'workstation_64bit') {
          if (subWeightShelf) subWeightShelf.gain.setValueAtTime(3.4, t);
          warmShelf.gain.setValueAtTime(2.6, t);
          presencePeak.gain.setValueAtTime(2.8, t);
          airShelf.gain.setValueAtTime(3.8, t);
          gaussianLp.frequency.setValueAtTime(clampBiquadFrequency(ctx, 22000), t);
        } else if (profile === 'workstation_32bit') {
          if (subWeightShelf) subWeightShelf.gain.setValueAtTime(3.2, t);
          warmShelf.gain.setValueAtTime(2.8, t);
          presencePeak.gain.setValueAtTime(2.5, t);
          airShelf.gain.setValueAtTime(3.6, t);
          gaussianLp.frequency.setValueAtTime(clampBiquadFrequency(ctx, 20000), t);
        } else {
          // studio_hd
          if (subWeightShelf) subWeightShelf.gain.setValueAtTime(2.4, t);
          warmShelf.gain.setValueAtTime(3.2, t);
          presencePeak.gain.setValueAtTime(2.2, t);
          airShelf.gain.setValueAtTime(2.4, t);
          gaussianLp.frequency.setValueAtTime(clampBiquadFrequency(ctx, 17500), t);
        }
      }
      if (earlyRefReturnGain) {
        const erLevel =
          currentMode === 'off'
            ? 0
            : profile === 'workstation_128bit'
            ? 0.25
            : profile === 'workstation_64bit'
            ? 0.23
            : profile === 'workstation_32bit'
            ? 0.21
            : profile === 'symphonic_ultra'
            ? 0.25
            : profile === 'arcade_fm'
            ? 0.08
            : profile === 'snes_classic'
            ? 0.1
            : 0.17;
        earlyRefReturnGain.gain.setValueAtTime(erLevel, t);
      }
      if (saturatorNode) {
        const drive =
          profile === 'arcade_fm'
            ? 1.85
            : profile === 'snes_classic'
            ? 1.52
            : profile === 'workstation_128bit'
            ? 1.22
            : profile === 'workstation_64bit'
            ? 1.26
            : profile === 'workstation_32bit'
            ? 1.32
            : 1.42;
        const pts = profile === 'workstation_128bit' ? 8192 : 4096;
        saturatorNode.curve = createSnesSoftClipCurve(pts, drive);
      }
    };

    const applyEchoMode = (mode: SnesEchoMode) => {
      currentMode = mode;
      const t = ctx.currentTime;
      syncChorusGain(mode, currentProfile);
      applySynthProfile(currentProfile);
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
        echoFilterL.frequency.setValueAtTime(4350, t);
        echoFilterR.frequency.setValueAtTime(4350, t);
        fbCrossLR.gain.setValueAtTime(0.48, t);
        fbCrossRL.gain.setValueAtTime(0.46, t);
        echoWetReturn.gain.setValueAtTime(0.48, t);
      } else {
        // classic SNES SMW/CT FIR-like warm echo
        delayL.delayTime.setValueAtTime(0.168, t);
        delayR.delayTime.setValueAtTime(0.214, t);
        echoFilterL.frequency.setValueAtTime(3450, t);
        echoFilterR.frequency.setValueAtTime(3450, t);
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
        syncChorusGain(currentMode, currentProfile);
      },
      setSynthProfile: applySynthProfile,
      getSynthProfile: () => currentProfile,
    };
  } catch {
    return null;
  }
}

export interface SnesSfxMasterBusNodes {
  sfxInput: GainNode;
  setStereoDepth: (enabled: boolean) => void;
}

/**
 * 64-Bit Double-Precision Mastering Bus for Game Media Sounds & Sound Effects:
 * 28 Hz sub-clean HPF -> 110 Hz Punch Shelf -> 2.85 kHz Clarity Peak -> 10.5 kHz Sparkle -> 4096pt 4x Clipper -> Brickwall Limiter + Haas Stereo Room.
 */
export function buildSnesSfxMasterBus(
  ctx: AudioContext,
  masterGain: GainNode
): SnesSfxMasterBusNodes | null {
  try {
    const now = ctx.currentTime;
    const sfxInput = ctx.createGain();
    sfxInput.gain.setValueAtTime(0.84, now);

    let chain: AudioNode = sfxInput;

    if (typeof ctx.createBiquadFilter === 'function') {
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(28, now);
      hp.Q.setValueAtTime(0.7, now);
      chain.connect(hp);
      chain = hp;

      const punch = ctx.createBiquadFilter();
      punch.type = 'lowshelf';
      punch.frequency.setValueAtTime(110, now);
      punch.gain.setValueAtTime(2.2, now);
      chain.connect(punch);
      chain = punch;

      const clarity = ctx.createBiquadFilter();
      clarity.type = 'peaking';
      clarity.frequency.setValueAtTime(2850, now);
      clarity.Q.setValueAtTime(0.9, now);
      clarity.gain.setValueAtTime(1.8, now);
      chain.connect(clarity);
      chain = clarity;

      const air = ctx.createBiquadFilter();
      air.type = 'highshelf';
      air.frequency.setValueAtTime(10500, now);
      air.gain.setValueAtTime(1.6, now);
      chain.connect(air);
      chain = air;
    }

    if (typeof ctx.createWaveShaper === 'function') {
      const saturator = ctx.createWaveShaper();
      saturator.curve = createSnesSoftClipCurve(8192, 1.22);
      saturator.oversample = '4x';
      chain.connect(saturator);
      chain = saturator;
    }

    if (typeof ctx.createDynamicsCompressor === 'function') {
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.setValueAtTime(-5.0, now);
      limiter.knee.setValueAtTime(4.0, now);
      limiter.ratio.setValueAtTime(10, now);
      limiter.attack.setValueAtTime(0.001, now);
      limiter.release.setValueAtTime(0.065, now);
      chain.connect(limiter);
      chain = limiter;
    }

    chain.connect(masterGain);

    let roomReturn: GainNode | null = null;
    if (
      typeof ctx.createDelay === 'function' &&
      typeof ctx.createChannelMerger === 'function'
    ) {
      try {
        const tapL = ctx.createDelay(0.06);
        const tapR = ctx.createDelay(0.06);
        tapL.delayTime.setValueAtTime(0.012, now);
        tapR.delayTime.setValueAtTime(0.019, now);
        const merger = ctx.createChannelMerger(2);
        roomReturn = ctx.createGain();
        roomReturn.gain.setValueAtTime(0.14, now);
        sfxInput.connect(tapL);
        sfxInput.connect(tapR);
        tapL.connect(merger, 0, 0);
        tapR.connect(merger, 0, 1);
        if (typeof ctx.createBiquadFilter === 'function') {
          const damp = ctx.createBiquadFilter();
          damp.type = 'lowpass';
          damp.frequency.setValueAtTime(5200, now);
          merger.connect(damp);
          damp.connect(roomReturn);
        } else {
          merger.connect(roomReturn);
        }
        roomReturn.connect(masterGain);
      } catch {
        // Ignore Haas spatializer in minimal mocks
      }
    }

    return {
      sfxInput,
      setStereoDepth: (enabled: boolean) => {
        if (roomReturn) {
          roomReturn.gain.setValueAtTime(enabled ? 0.14 : 0, ctx.currentTime);
        }
      },
    };
  } catch {
    return null;
  }
}
