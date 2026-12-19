/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import { Volume2, VolumeX, Music, RotateCcw, X, Gamepad2, Keyboard, Compass, ShieldAlert, Monitor, Maximize2, Minimize2, Hammer, Crown, Map as MapIcon, Bug, Tv, FolderOpen, Lock, Shuffle, Globe, Flame, LogIn, LogOut, ShieldCheck, Scale, Disc3, Play, Square, ChevronLeft, ChevronRight, Languages, Puzzle, AlertTriangle, Upload, Download } from 'lucide-react';
import { LevelData, GameDifficulty, ResolutionScale, GraphicsQuality } from '../game/types.ts';
import type { AgeRatingChoice } from '../game/ageRating.ts';
import { createWorld1_1, createSecretVault, createWorld1_2, createWorld2_2, createWorldGhostHouse, createWorld1_4, createEndlessLevel, normalizeEndlessSeed, formatEndlessSeed } from '../game/levels.ts';
import {
  ALL_DIGITAL_AUDIO_FORMATS,
  ALL_REPO_TESTABLE_AUDIO_FORMATS,
  DigitalAudioUltraHdMode,
  GEW_DIGITAL_FORMATS,
  SMT_DIGITAL_FORMATS,
  SoundEngine,
  type SnesEchoMode,
  type SnesSynthProfile,
} from '../game/audio.ts';
import {
  formatSoundTestDuration,
  getDetectedAudioFolders,
  getMultiFolderAudioTestCatalog,
  getSoundTestCatalog,
  getUnifiedAudioItemDownloadBytes,
  parseScannedAudioFileBytes,
  stepSoundTestIndex,
  UnifiedAudioTestItem,
} from '../game/soundTest.ts';
import { GAME_EXTENSIONS_CATALOG, GameExtensionsLoadResult, isExtensionEnabled } from '../game/extensions.ts';
import { useUiTranslation } from './UniversalTranslator.tsx';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectLevel: (level: LevelData) => void;
  onRestart: () => void;
  isMuted: boolean;
  onToggleMute: () => void;
  musicEnabled: boolean;
  onToggleMusic: () => void;
  volume: number;
  onVolumeChange: (vol: number) => void;
  crtFilter: boolean;
  onToggleCrt: () => void;
  difficulty: GameDifficulty;
  onSelectDifficulty: (diff: GameDifficulty) => void;
  resolutionScale: ResolutionScale;
  onSelectResolution: (scale: ResolutionScale) => void;
  graphicsQuality?: GraphicsQuality;
  onSelectGraphicsQuality?: (quality: GraphicsQuality) => void;
  sharpHdContours?: boolean;
  onToggleSharpHdContours?: () => void;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  touchOverlayOnCanvas?: boolean;
  onToggleTouchOverlay?: () => void;
  onOpenLevelEditor?: () => void;
  onStartSingleplayer?: () => void;
  onStartSmwWorldMap?: () => void;
  onLoadSmwWorldProgress?: () => void;
  onOpenCommunityMode?: () => void;
  smwSavedSlotsCount?: number;
  isDebugMode?: boolean;
  onToggleDebugMode?: () => void;
  smartTvMode?: boolean;
  onToggleSmartTvMode?: () => void;
  smartTvJumpWithUp?: boolean;
  onToggleSmartTvJumpWithUp?: () => void;
  smartTvAutoRun?: boolean;
  onToggleSmartTvAutoRun?: () => void;
  localCoopEnabled?: boolean;
  onToggleLocalCoop?: () => void;
  isModeAndEditorLocked?: boolean;
  currentEndlessSeedCode?: string;
  isSignedIn?: boolean;
  authDisplayName?: string | null;
  onSignInGoogle?: () => Promise<void>;
  onSignOutGoogle?: () => Promise<void>;
  isBureaucrat?: boolean;
  isDeveloperMode?: boolean;
  onSetDeveloperMode?: (enabled: boolean) => void;
  onOpenDeveloperPage?: () => void;
  onOpenLegalModal?: () => void;
  onSoundTestPlayed?: () => void;
  ageChoice?: AgeRatingChoice;
  replaceFemboyWithPeach?: boolean;
  onSelectAgeChoice?: (choice: 'under18' | 'adult18plus') => void;
  onToggleReplaceFemboyWithPeach?: (enabled: boolean) => void;
  onOpenLiveTranslator?: () => void;
  extensionsState?: GameExtensionsLoadResult;
  onOpenExtensionsManager?: () => void;
  onOpenBureaucratAdmin?: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  onSelectLevel,
  onRestart,
  isMuted,
  onToggleMute,
  musicEnabled,
  onToggleMusic,
  volume,
  onVolumeChange,
  crtFilter,
  onToggleCrt,
  difficulty,
  onSelectDifficulty,
  resolutionScale,
  onSelectResolution,
  graphicsQuality = 'hd',
  onSelectGraphicsQuality,
  sharpHdContours = true,
  onToggleSharpHdContours,
  isFullscreen = false,
  onToggleFullscreen,
  touchOverlayOnCanvas = true,
  onToggleTouchOverlay,
  onOpenLevelEditor,
  onStartSingleplayer,
  onStartSmwWorldMap,
  onLoadSmwWorldProgress,
  onOpenCommunityMode,
  smwSavedSlotsCount = 0,
  isDebugMode = false,
  onToggleDebugMode,
  smartTvMode = false,
  onToggleSmartTvMode,
  localCoopEnabled = false,
  onToggleLocalCoop,
  smartTvJumpWithUp = true,
  onToggleSmartTvJumpWithUp,
  smartTvAutoRun = false,
  onToggleSmartTvAutoRun,
  isModeAndEditorLocked = false,
  currentEndlessSeedCode,
  isSignedIn = false,
  authDisplayName = null,
  onSignInGoogle,
  onSignOutGoogle,
  isBureaucrat = false,
  isDeveloperMode = false,
  onSetDeveloperMode,
  onOpenDeveloperPage,
  onOpenLegalModal,
  onSoundTestPlayed,
  ageChoice = 'unset',
  replaceFemboyWithPeach = false,
  onSelectAgeChoice,
  onToggleReplaceFemboyWithPeach,
  onOpenLiveTranslator,
  extensionsState,
  onOpenExtensionsManager,
  onOpenBureaucratAdmin,
}) => {
  const {
    languageCode,
    languageMeta,
    supportedLanguages,
    setLanguageCode,
    detectAndSetBrowserLanguage,
    isTranslating,
    translationError,
  } = useUiTranslation();
  const [languageFilter, setLanguageFilter] = useState('');
  const [customLanguageInput, setCustomLanguageInput] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authErr, setAuthErr] = useState('');
  const [endlessSeedInput, setEndlessSeedInput] = useState<string>(() =>
    currentEndlessSeedCode || formatEndlessSeed(Date.now())
  );
  const [soundTestIdx, setSoundTestIdx] = useState<number>(0);
  const [soundTestPlayingId, setSoundTestPlayingId] = useState<string | null>(null);
  const [soundTestListOpen, setSoundTestListOpen] = useState<boolean>(false);
  const [snesEchoMode, setSnesEchoMode] = useState<SnesEchoMode>(() => SoundEngine.get().getSnesEchoMode());
  const [snesSynthProfile, setSnesSynthProfile] = useState<SnesSynthProfile>(() => SoundEngine.get().getSnesSynthProfile());
  const [ultraSynthEnabled, setUltraSynthEnabled] = useState<boolean>(() => SoundEngine.get().isUltraSynthEnabled());
  const [digitalAudioMode, setDigitalAudioMode] = useState<DigitalAudioUltraHdMode>(() =>
    SoundEngine.get().getDigitalAudioMode()
  );
  const [digitalAssetNotice, setDigitalAssetNotice] = useState<string | null>(
    () => SoundEngine.get().getStatus().loadedDigitalAsset?.summary ?? null
  );
  const [digitalAssetError, setDigitalAssetError] = useState<string | null>(null);
  const [repoHdAssets, setRepoHdAssets] = useState<
    Array<{ fileName: string; ext: string; folder: string; ecosystem: 'SMT' | 'GEW'; sampleCount: number }>
  >(() => SoundEngine.get().getStatus().activeRepoDigitalAssets);
  const [repoLoadedCount, setRepoLoadedCount] = useState<number>(
    () => SoundEngine.get().getStatus().loadedRepoDigitalCount
  );
  const [scannedLocalAudioItems, setScannedLocalAudioItems] = useState<UnifiedAudioTestItem[]>([]);
  const [selectedAudioFolder, setSelectedAudioFolder] = useState<string>('ALL');
  const [folderScanNotice, setFolderScanNotice] = useState<string | null>(null);

  const syncDigitalRepoUiStatus = () => {
    const st = SoundEngine.get().getStatus();
    setRepoHdAssets(st.activeRepoDigitalAssets);
    setRepoLoadedCount(st.loadedRepoDigitalCount);
    setUltraSynthEnabled(st.ultraSynthEnabled);
  };

  const soundTestCatalog = useMemo(() => getSoundTestCatalog(), []);
  const repoMultiFolderCatalog = useMemo(() => getMultiFolderAudioTestCatalog(), []);
  const combinedMultiFolderCatalog = useMemo(
    () => [...repoMultiFolderCatalog, ...scannedLocalAudioItems],
    [repoMultiFolderCatalog, scannedLocalAudioItems]
  );
  const detectedAudioFolders = useMemo(
    () => getDetectedAudioFolders(combinedMultiFolderCatalog),
    [combinedMultiFolderCatalog]
  );
  const filteredMultiFolderCatalog = useMemo(
    () =>
      selectedAudioFolder === 'ALL'
        ? combinedMultiFolderCatalog
        : combinedMultiFolderCatalog.filter((item) => item.folder === selectedAudioFolder),
    [combinedMultiFolderCatalog, selectedAudioFolder]
  );
  const selectedSoundItem = soundTestCatalog[soundTestIdx] || soundTestCatalog[0];

  const handlePlaySoundTestItem = (idx: number) => {
    const item = soundTestCatalog[idx];
    if (!item) return;
    setSoundTestIdx(idx);
    const engine = SoundEngine.get();
    onSoundTestPlayed?.();
    if (item.entry.kind === 'music') {
      engine.playSoundTestMusic(item.entry.track);
      setSoundTestPlayingId(item.entry.track);
    } else {
      engine.playSoundTestJingle(item.entry.jingleId);
      setSoundTestPlayingId(item.entry.jingleId);
    }
    syncDigitalRepoUiStatus();
  };

  const handlePlayUnifiedAudioItem = (audioItem: UnifiedAudioTestItem) => {
    const engine = SoundEngine.get();
    onSoundTestPlayed?.();
    if (audioItem.kind === 'midi' && audioItem.midiBgm) {
      const matchStem = audioItem.mappedTrack || audioItem.mappedJingle || audioItem.midiEntry?.stem;
      engine.playSoundTestCustomMidi(audioItem.midiBgm, matchStem);
      setSoundTestPlayingId(audioItem.id);
      if (audioItem.mappedTrack) {
        const matchIdx = soundTestCatalog.findIndex(
          (c) => c.entry.kind === 'music' && c.entry.track === audioItem.mappedTrack
        );
        if (matchIdx >= 0) setSoundTestIdx(matchIdx);
      }
    } else if (audioItem.digitalEntry) {
      engine.playSoundTestDigitalFile(audioItem.digitalEntry);
      setDigitalAudioMode(engine.getDigitalAudioMode());
      setSoundTestPlayingId(audioItem.id);
      if (audioItem.mappedTrack) {
        const matchIdx = soundTestCatalog.findIndex(
          (c) => c.entry.kind === 'music' && c.entry.track === audioItem.mappedTrack
        );
        if (matchIdx >= 0) setSoundTestIdx(matchIdx);
      }
    }
    syncDigitalRepoUiStatus();
  };

  const handlePreviewUnifiedAudioSample = (audioItem: UnifiedAudioTestItem) => {
    if (!audioItem.digitalEntry) return;
    onSoundTestPlayed?.();
    SoundEngine.get().previewRepoDigitalAssetSample(audioItem.digitalEntry, 0);
    syncDigitalRepoUiStatus();
  };

  const handleDownloadUnifiedAudioItem = (audioItem: UnifiedAudioTestItem) => {
    const raw = getUnifiedAudioItemDownloadBytes(audioItem);
    if (!raw || raw.byteLength === 0) return;
    const copy = new Uint8Array(raw.byteLength);
    copy.set(raw);
    const blob = new Blob([copy.buffer], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = audioItem.fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleScanAudioFolderOrFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (fileList.length === 0) return;

    const detected: UnifiedAudioTestItem[] = [];
    for (const file of fileList) {
      try {
        const relPath =
          (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
        const buf = await file.arrayBuffer();
        const item = parseScannedAudioFileBytes(new Uint8Array(buf), file.name, relPath);
        if (item) {
          detected.push(item);
        }
      } catch {
        // Skip unreadable or unsupported files while scanning folder
      }
    }

    if (detected.length === 0) {
      setFolderScanNotice(
        `Nenhum som compatível (${ALL_REPO_TESTABLE_AUDIO_FORMATS.slice(0, 6).join(', ')}...) encontrado na seleção.`
      );
      return;
    }

    setScannedLocalAudioItems((prev) => {
      const merged = new Map<string, UnifiedAudioTestItem>();
      for (const existing of prev) merged.set(existing.id, existing);
      for (const item of detected) merged.set(item.id, item);
      return Array.from(merged.values());
    });
    const firstFolder = detected[0]?.folder;
    if (firstFolder) {
      setSelectedAudioFolder(firstFolder);
    }
    setFolderScanNotice(`${detected.length} arquivo(s) de som detectado(s) e pronto(s) para teste.`);
  };

  const handleStopSoundTest = () => {
    SoundEngine.get().stopSoundTest();
    setSoundTestPlayingId(null);
    onSoundTestPlayed?.();
    syncDigitalRepoUiStatus();
  };

  const handleSelectSnesEchoMode = (mode: SnesEchoMode) => {
    SoundEngine.get().setSnesEchoMode(mode);
    setSnesEchoMode(mode);
  };

  const handleSelectSnesSynthProfile = (profile: SnesSynthProfile) => {
    SoundEngine.get().setSnesSynthProfile(profile);
    setSnesSynthProfile(profile);
  };

  const handleToggleUltraSynth = () => {
    const next = !ultraSynthEnabled;
    SoundEngine.get().setUltraSynthEnabled(next);
    setUltraSynthEnabled(next);
  };

  const handleSelectDigitalAudioMode = (mode: DigitalAudioUltraHdMode) => {
    SoundEngine.get().setDigitalAudioMode(mode);
    setDigitalAudioMode(mode);
    syncDigitalRepoUiStatus();
  };

  const handleDigitalFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setDigitalAssetError(null);
    try {
      const buf = await file.arrayBuffer();
      const parsed = SoundEngine.get().importDigitalAudioFile(new Uint8Array(buf), file.name);
      setDigitalAudioMode(SoundEngine.get().getDigitalAudioMode());
      setDigitalAssetNotice(parsed.summary);
      if (!parsed.sequenceMidi) {
        SoundEngine.get().previewImportedDigitalSample(0);
      }
      onSoundTestPlayed?.();
    } catch (err) {
      setDigitalAssetError(
        err instanceof Error ? err.message : 'Não foi possível ler o arquivo de dados digitais.'
      );
    }
  };

  const handleClearDigitalAsset = () => {
    SoundEngine.get().clearImportedDigitalAudio();
    setDigitalAssetNotice(null);
    setDigitalAssetError(null);
  };

  useEffect(() => {
    if (isOpen) {
      setSnesEchoMode(SoundEngine.get().getSnesEchoMode());
      setSnesSynthProfile(SoundEngine.get().getSnesSynthProfile());
      setUltraSynthEnabled(SoundEngine.get().isUltraSynthEnabled());
      setDigitalAudioMode(SoundEngine.get().getDigitalAudioMode());
      setDigitalAssetNotice(SoundEngine.get().getStatus().loadedDigitalAsset?.summary ?? null);
      syncDigitalRepoUiStatus();
      if (currentEndlessSeedCode) {
        setEndlessSeedInput(currentEndlessSeedCode);
      }
    } else {
      setSoundTestPlayingId(null);
    }
  }, [isOpen, currentEndlessSeedCode]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="relative w-full max-w-lg bg-stone-900 border-2 border-stone-600 rounded-xl shadow-2xl p-6 text-stone-100 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-stone-800">
          <div className="flex items-center gap-2">
            <Gamepad2 className="w-6 h-6 text-amber-400" />
            <h2 className="text-base sm:text-lg font-['Press_Start_2P',monospace] text-amber-400">
              CONFIGURAÇÕES
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-stone-800 text-stone-400 hover:text-white transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content sections */}
        <div className="space-y-6 pt-4 text-xs sm:text-sm">
          {/* Google Account & Bureaucrat Developer Mode Switcher */}
          {(onSignInGoogle || isBureaucrat) && (
            <div className="bg-stone-800/75 border border-stone-700 rounded-lg p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 min-w-0">
                  <ShieldCheck className={`w-4 h-4 shrink-0 ${isBureaucrat ? 'text-amber-400' : isSignedIn ? 'text-emerald-400' : 'text-stone-400'}`} />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-stone-100 truncate">
                      {isSignedIn
                        ? `Conta Google: ${authDisplayName || 'Conectado'}`
                        : 'Conta Google (Opcional)'}
                    </div>
                    <div className="text-[10px] text-stone-400">
                      {isBureaucrat
                        ? 'Conta de burocrata verificada'
                        : isSignedIn
                        ? 'Sessão autenticada'
                        : 'Entre com uma conta de burocrata para alternar o Modo Desenvolvedor'}
                    </div>
                  </div>
                </div>
                {isSignedIn && onSignOutGoogle ? (
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={async () => {
                      setAuthBusy(true);
                      setAuthErr('');
                      try {
                        await onSignOutGoogle();
                      } catch (err) {
                        setAuthErr(err instanceof Error ? err.message : 'Falha ao sair');
                      } finally {
                        setAuthBusy(false);
                      }
                    }}
                    className="px-2.5 py-1.5 rounded bg-stone-700 hover:bg-stone-600 text-stone-200 text-[11px] font-medium flex items-center gap-1 cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sair</span>
                  </button>
                ) : onSignInGoogle ? (
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={async () => {
                      setAuthBusy(true);
                      setAuthErr('');
                      try {
                        await onSignInGoogle();
                      } catch (err) {
                        setAuthErr(err instanceof Error ? err.message : 'Falha no login Google');
                      } finally {
                        setAuthBusy(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>{authBusy ? 'Entrando...' : 'Entrar com Google'}</span>
                  </button>
                ) : null}
              </div>

              {authErr && (
                <div className="text-[10px] text-red-300 bg-red-950/60 border border-red-700/50 rounded px-2 py-1">
                  {authErr}
                </div>
              )}

              {isBureaucrat && onSetDeveloperMode && (
                <div className="pt-2.5 border-t border-stone-700/70 space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div>
                      <div className="font-['Press_Start_2P',monospace] text-[10px] text-amber-300 flex items-center gap-1.5">
                        <Flame className={`w-3.5 h-3.5 shrink-0 ${isDeveloperMode ? 'text-red-400' : 'text-stone-400'}`} />
                        <span>MODO DESENVOLVEDOR</span>
                      </div>
                      <div className="text-[10px] text-stone-400 mt-0.5">
                        Alterne entre perfil de Jogador padrão ou Desenvolvedor
                      </div>
                    </div>

                    <div className="inline-flex rounded-lg bg-stone-900 p-0.5 border border-stone-700 shrink-0">
                      <button
                        type="button"
                        onClick={() => onSetDeveloperMode(false)}
                        aria-pressed={!isDeveloperMode}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                          !isDeveloperMode
                            ? 'bg-emerald-600 text-white shadow'
                            : 'text-stone-400 hover:text-stone-200'
                        }`}
                      >
                        Não (Jogador)
                      </button>
                      <button
                        type="button"
                        onClick={() => onSetDeveloperMode(true)}
                        aria-pressed={isDeveloperMode}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                          isDeveloperMode
                            ? 'bg-red-600 text-white shadow'
                            : 'text-stone-400 hover:text-stone-200'
                        }`}
                      >
                        Desenvolvedor
                      </button>
                    </div>
                  </div>

                  {isDeveloperMode && onOpenDeveloperPage && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={onOpenDeveloperPage}
                        className="px-2.5 py-1 rounded bg-red-950/90 hover:bg-red-900 border border-red-500/70 text-red-200 text-[10px] font-['Press_Start_2P',monospace] flex items-center gap-1.5 cursor-pointer"
                      >
                        <Flame className="w-3 h-3 text-red-400" />
                        <span>ABRIR PÁGINA DEV</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Bureaucrat Extensions Manager Trigger */}
              {onOpenExtensionsManager && (
                <div className="pt-2.5 border-t border-stone-700/70 flex items-center justify-between gap-2 flex-wrap">
                  <div className="min-w-0">
                    <div className="font-bold text-xs text-stone-100 flex items-center gap-1.5">
                      <Puzzle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span>Extensões do Jogo</span>
                    </div>
                    <div className="text-[10px] text-stone-400 mt-0.5">
                      {extensionsState && !extensionsState.loaded && extensionsState.status !== 'loading'
                        ? 'Falha ao carregar extensões ao entrar no jogo'
                        : extensionsState
                        ? `${GAME_EXTENSIONS_CATALOG.filter(e => isExtensionEnabled(extensionsState.states, e.id)).length}/${GAME_EXTENSIONS_CATALOG.length} ativas · ${isBureaucrat ? 'Gerenciar como burocrata' : 'Visualização'}`
                        : 'Ativar ou desativar extensões no servidor'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenExtensionsManager();
                    }}
                    className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                      extensionsState && !extensionsState.loaded && extensionsState.status !== 'loading'
                        ? 'bg-amber-600 hover:bg-amber-500 border-amber-400 text-stone-950'
                        : 'bg-stone-900 hover:bg-stone-700 border-stone-600 text-stone-100'
                    }`}
                  >
                    {extensionsState && !extensionsState.loaded && extensionsState.status !== 'loading' ? (
                      <AlertTriangle className="w-3.5 h-3.5" />
                    ) : (
                      <Puzzle className="w-3.5 h-3.5 text-amber-400" />
                    )}
                    <span>{isBureaucrat ? 'Gerenciar Extensões' : 'Ver Extensões'}</span>
                  </button>
                </div>
              )}

              {/* Exclusive Bureaucrat Admin Console Trigger */}
              {isBureaucrat && onOpenBureaucratAdmin && (
                <div className="pt-2.5 border-t border-stone-700/70 flex items-center justify-between gap-2 flex-wrap">
                  <div className="min-w-0">
                    <div className="font-bold text-xs text-stone-100 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span>Portal Administrativo Burocrata</span>
                    </div>
                    <div className="text-[10px] text-stone-400 mt-0.5">
                      Usuários, Banco Firebase, extensões e bots anti-trapaça
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenBureaucratAdmin();
                    }}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Abrir Painel Burocrata</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Level Selector */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <Compass className="w-4 h-4 text-amber-400" />
              <h3 className="font-['Press_Start_2P',monospace] text-[11px] text-stone-200">
                ESCOLHER FASE
              </h3>
              {isModeAndEditorLocked && (
                <span className="ml-auto inline-flex items-center gap-1 text-[10px] font-mono font-bold text-amber-300">
                  <Lock className="w-3 h-3 text-amber-400" />
                  Bloqueado em partida
                </span>
              )}
            </div>
            {isModeAndEditorLocked && (
              <div className="mb-2.5 px-3 py-2 rounded-lg bg-amber-950/55 border border-amber-500/40 text-[11px] text-amber-200/95 flex items-start gap-2">
                <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                <span>
                  Troca de modo, seleção de fase e Editor de Fases ficam bloqueados após iniciar o jogo
                  (permitido apenas no Modo Desenvolvedor ou usando o Editor de Fases).
                </span>
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isModeAndEditorLocked}
                onClick={() => {
                  if (isModeAndEditorLocked) return;
                  onSelectLevel(createWorld1_1());
                  onClose();
                }}
                className="px-3 py-2.5 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-700 hover:border-amber-500 disabled:opacity-45 disabled:hover:bg-stone-800 disabled:hover:border-stone-700 disabled:cursor-not-allowed font-medium text-left transition flex flex-col cursor-pointer"
              >
                <span className="font-bold text-amber-400">Mundo 1-1</span>
                <span className="text-[10px] text-stone-400">Superfície clássica do NES</span>
              </button>

              <button
                type="button"
                disabled={isModeAndEditorLocked}
                onClick={() => {
                  if (isModeAndEditorLocked) return;
                  onSelectLevel(createSecretVault());
                  onClose();
                }}
                className="px-3 py-2.5 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-700 hover:border-amber-500 disabled:opacity-45 disabled:hover:bg-stone-800 disabled:hover:border-stone-700 disabled:cursor-not-allowed font-medium text-left transition flex flex-col cursor-pointer"
              >
                <span className="font-bold text-sky-400">Cofre Secreto</span>
                <span className="text-[10px] text-stone-400">Moedas do cano subterrâneo</span>
              </button>

              <button
                type="button"
                disabled={isModeAndEditorLocked}
                onClick={() => {
                  if (isModeAndEditorLocked) return;
                  onSelectLevel(createWorld1_2());
                  onClose();
                }}
                className="px-3 py-2.5 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-700 hover:border-amber-500 disabled:opacity-45 disabled:hover:bg-stone-800 disabled:hover:border-stone-700 disabled:cursor-not-allowed font-medium text-left transition flex flex-col cursor-pointer"
              >
                <span className="font-bold text-blue-400">Mundo 1-2</span>
                <span className="text-[10px] text-stone-400">Cavernas Subterrâneas</span>
              </button>

              <button
                type="button"
                disabled={isModeAndEditorLocked}
                onClick={() => {
                  if (isModeAndEditorLocked) return;
                  onSelectLevel(createWorld2_2());
                  onClose();
                }}
                className="px-3 py-2.5 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-700 hover:border-cyan-400 disabled:opacity-45 disabled:hover:bg-stone-800 disabled:hover:border-stone-700 disabled:cursor-not-allowed font-medium text-left transition flex flex-col cursor-pointer"
              >
                <span className="font-bold text-cyan-400">Mundo 2-2 (Água)</span>
                <span className="text-[10px] text-stone-400">Fase Aquática Submarina</span>
              </button>

              <button
                type="button"
                disabled={isModeAndEditorLocked}
                onClick={() => {
                  if (isModeAndEditorLocked) return;
                  onSelectLevel(createWorldGhostHouse());
                  onClose();
                }}
                className="px-3 py-2.5 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-700 hover:border-purple-400 disabled:opacity-45 disabled:hover:bg-stone-800 disabled:hover:border-stone-700 disabled:cursor-not-allowed font-medium text-left transition flex flex-col cursor-pointer"
              >
                <span className="font-bold text-purple-300">Mansão de Fantasmas</span>
                <span className="text-[10px] text-stone-400">Boo, Dry Bones e salões assombrados</span>
              </button>

              <button
                type="button"
                disabled={isModeAndEditorLocked}
                onClick={() => {
                  if (isModeAndEditorLocked) return;
                  onSelectLevel(createWorld1_4());
                  onClose();
                }}
                className="px-3 py-2.5 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-700 hover:border-red-500 disabled:opacity-45 disabled:hover:bg-stone-800 disabled:hover:border-stone-700 disabled:cursor-not-allowed font-medium text-left transition flex flex-col cursor-pointer"
              >
                <span className="font-bold text-red-400">Mundo 1-4 (Castelo)</span>
                <span className="text-[10px] text-stone-400">Lava, Ponte e Rei Koopa</span>
              </button>

              <div className="col-span-2 p-3 rounded-lg bg-stone-800/90 border border-stone-700 hover:border-emerald-400/70 transition space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="block font-bold text-emerald-400">Modo Sem Fim (Cíclico + Seed)</span>
                    <span className="text-[10px] text-stone-400 block">
                      1 Overworld → 2 Caverna → 3 Água → 4 Mansão → 5 Castelo
                    </span>
                  </div>
                  {currentEndlessSeedCode && (
                    <span className="text-[10px] font-mono text-emerald-300 shrink-0">
                      Atual: {currentEndlessSeedCode}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <label className="text-[10px] font-mono text-stone-300 shrink-0" htmlFor="endless-seed-input">
                    SEED:
                  </label>
                  <input
                    id="endless-seed-input"
                    type="text"
                    value={endlessSeedInput}
                    disabled={isModeAndEditorLocked}
                    maxLength={24}
                    placeholder="Ex: 0012345 ou MARIO77"
                    onChange={e => setEndlessSeedInput(e.target.value)}
                    className="flex-1 min-w-0 px-2 py-1 rounded bg-stone-900 border border-stone-600 focus:border-emerald-400 focus:outline-none text-[11px] font-mono text-emerald-200 disabled:opacity-50"
                  />
                  <button
                    type="button"
                    disabled={isModeAndEditorLocked}
                    title="Gerar Seed Aleatória"
                    onClick={() => {
                      const rnd = Math.floor(Math.random() * 9999999) + 1;
                      setEndlessSeedInput(formatEndlessSeed(rnd));
                    }}
                    className="px-2 py-1 rounded bg-stone-700 hover:bg-stone-600 border border-stone-600 text-stone-200 text-[10px] font-mono flex items-center gap-1 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer shrink-0"
                  >
                    <Shuffle className="w-3 h-3 text-emerald-300" />
                    <span className="hidden sm:inline">Aleatória</span>
                  </button>
                  <button
                    type="button"
                    disabled={isModeAndEditorLocked}
                    onClick={() => {
                      if (isModeAndEditorLocked) return;
                      const numericSeed = normalizeEndlessSeed(endlessSeedInput);
                      setEndlessSeedInput(formatEndlessSeed(numericSeed));
                      onSelectLevel(createEndlessLevel(numericSeed, 1));
                      onClose();
                    }}
                    className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-['Press_Start_2P',monospace] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer shrink-0"
                  >
                    JOGAR
                  </button>
                </div>
              </div>

              {onStartSingleplayer && (
                <button
                  type="button"
                  disabled={isModeAndEditorLocked}
                  onClick={() => {
                    if (isModeAndEditorLocked) return;
                    onClose();
                    onStartSingleplayer();
                  }}
                  className="col-span-2 px-3 py-2.5 rounded-lg bg-pink-950/70 hover:bg-pink-900/80 border border-pink-500/60 hover:border-pink-400 disabled:opacity-45 disabled:hover:bg-pink-950/70 disabled:hover:border-pink-500/60 disabled:cursor-not-allowed font-medium text-left transition flex items-center justify-between cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <Crown className="w-4 h-4 text-pink-300 shrink-0" />
                    <div>
                      <span className="block font-bold text-pink-300">Modo Singleplayer (7 Mundos · 35 Fases)</span>
                      <span className="text-[10px] text-pink-100/75">
                        Overworld, Caverna, Água, Mansão e Castelo com Seed PRNG única a cada novo jogo
                      </span>
                    </div>
                  </div>
                  <span className="text-[9px] font-['Press_Start_2P',monospace] text-pink-200 shrink-0 inline-flex items-center gap-1">
                    {isModeAndEditorLocked && <Lock className="w-3 h-3" />}
                    {isModeAndEditorLocked ? 'BLOQUEADO' : 'JOGAR'}
                  </span>
                </button>
              )}

              {onStartSmwWorldMap && (
                <button
                  type="button"
                  disabled={isModeAndEditorLocked}
                  onClick={() => {
                    if (isModeAndEditorLocked) return;
                    onClose();
                    onStartSmwWorldMap();
                  }}
                  className="col-span-2 px-3 py-2.5 rounded-lg bg-emerald-950/75 hover:bg-emerald-900/85 border border-emerald-500/65 hover:border-amber-400 disabled:opacity-45 disabled:hover:bg-emerald-950/75 disabled:hover:border-emerald-500/65 disabled:cursor-not-allowed font-medium text-left transition flex items-center justify-between cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <MapIcon className="w-4 h-4 text-amber-300 shrink-0" />
                    <div>
                      <span className="block font-bold text-emerald-300">Super Mario World (Beta V0.9)</span>
                      <span className="text-[10px] text-emerald-100/80">Overworld da Ilha WikiWorldWeb até o Castelo de Johannnnes89</span>
                    </div>
                  </div>
                  <span className="text-[9px] font-['Press_Start_2P',monospace] text-amber-300 shrink-0 inline-flex items-center gap-1">
                    {isModeAndEditorLocked && <Lock className="w-3 h-3" />}
                    {isModeAndEditorLocked ? 'BLOQUEADO' : 'MAPA'}
                  </span>
                </button>
              )}

              {onLoadSmwWorldProgress && (
                <button
                  type="button"
                  disabled={isModeAndEditorLocked}
                  onClick={() => {
                    if (isModeAndEditorLocked) return;
                    onClose();
                    onLoadSmwWorldProgress();
                  }}
                  className="col-span-2 px-3 py-2.5 rounded-lg bg-amber-950/70 hover:bg-amber-900/80 border border-amber-500/65 hover:border-amber-300 disabled:opacity-45 disabled:hover:bg-amber-950/70 disabled:hover:border-amber-500/65 disabled:cursor-not-allowed font-medium text-left transition flex items-center justify-between cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <FolderOpen className="w-4 h-4 text-amber-300 shrink-0" />
                    <div>
                      <span className="block font-bold text-amber-200">Carregar Progresso (Modo World)</span>
                      <span className="text-[10px] text-amber-100/75">
                        Continuar de um dos 3 slots salvos manualmente ({smwSavedSlotsCount}/3 ocupados)
                      </span>
                    </div>
                  </div>
                  <span className="text-[9px] font-['Press_Start_2P',monospace] text-amber-200 shrink-0 inline-flex items-center gap-1">
                    {isModeAndEditorLocked && <Lock className="w-3 h-3" />}
                    {isModeAndEditorLocked ? 'BLOQUEADO' : 'CARREGAR'}
                  </span>
                </button>
              )}

              {onOpenCommunityMode && (
                <button
                  type="button"
                  disabled={isModeAndEditorLocked}
                  onClick={() => {
                    if (isModeAndEditorLocked) return;
                    onClose();
                    onOpenCommunityMode();
                  }}
                  className="col-span-2 px-3 py-2.5 rounded-lg bg-indigo-950/75 hover:bg-indigo-900/85 border border-indigo-400/65 hover:border-sky-300 disabled:opacity-45 disabled:hover:bg-indigo-950/75 disabled:hover:border-indigo-400/65 disabled:cursor-not-allowed font-medium text-left transition flex items-center justify-between cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <Globe className="w-4 h-4 text-sky-300 shrink-0" />
                    <div>
                      <span className="block font-bold text-sky-200">Modo Comunidade (Fases na Nuvem)</span>
                      <span className="text-[10px] text-sky-100/75">
                        Jogue fases JSON enviadas por outros jogadores no Firebase
                      </span>
                    </div>
                  </div>
                  <span className="text-[9px] font-['Press_Start_2P',monospace] text-sky-200 shrink-0 inline-flex items-center gap-1">
                    {isModeAndEditorLocked && <Lock className="w-3 h-3" />}
                    {isModeAndEditorLocked ? 'BLOQUEADO' : 'EXPLORAR'}
                  </span>
                </button>
              )}
            </div>
            {onOpenLevelEditor && (
              <button
                type="button"
                disabled={isModeAndEditorLocked}
                onClick={() => {
                  if (isModeAndEditorLocked) return;
                  onClose();
                  onOpenLevelEditor();
                }}
                className="mt-2.5 w-full px-3 py-2.5 rounded-lg bg-sky-950/80 hover:bg-sky-900 border border-sky-500/60 hover:border-sky-400 disabled:opacity-45 disabled:hover:bg-sky-950/80 disabled:hover:border-sky-500/60 disabled:cursor-not-allowed font-medium text-left transition flex items-center justify-between cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <Hammer className="w-4 h-4 text-sky-400 shrink-0" />
                  <div>
                    <span className="block font-bold text-sky-300">Editor de Fases</span>
                    <span className="text-[10px] text-sky-200/75">Crie e edite suas próprias fases na memória temporária</span>
                  </div>
                </div>
                <span className="text-[9px] font-['Press_Start_2P',monospace] text-sky-300 inline-flex items-center gap-1">
                  {isModeAndEditorLocked && <Lock className="w-3 h-3" />}
                  {isModeAndEditorLocked ? 'BLOQUEADO' : 'ABRIR'}
                </span>
              </button>
            )}
          </div>

          {/* Audio Controls */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <Volume2 className="w-4 h-4 text-amber-400" />
              <h3 className="font-['Press_Start_2P',monospace] text-[11px] text-stone-200">
                ÁUDIO RETRÔ
              </h3>
            </div>
            <div className="space-y-3 bg-stone-800/60 p-3 rounded-lg border border-stone-800">
              <div className="flex items-center justify-between">
                <div>
                  <span className="flex items-center gap-2 text-stone-200 font-medium">
                    <Music className="w-4 h-4 text-amber-400" />
                    Música de Fundo
                  </span>
                  <span className="text-[10px] text-stone-400">Trilha sonora chiptune sintetizada em 8-bit</span>
                </div>
                <button
                  type="button"
                  onClick={onToggleMusic}
                  className={`px-3 py-1.5 rounded text-[11px] font-bold font-['Press_Start_2P',monospace] text-[9px] transition ${
                    musicEnabled ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-950' : 'bg-stone-700 hover:bg-stone-600 text-stone-300'
                  }`}
                >
                  {musicEnabled ? 'LIGADA' : 'DESLIGADA'}
                </button>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-stone-700/60">
                <span className="flex items-center gap-2 text-stone-300">
                  {isMuted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4 text-amber-400" />}
                  Efeitos Sonoros (SFX)
                </span>
                <button
                  type="button"
                  onClick={onToggleMute}
                  className={`px-3 py-1 rounded text-[11px] font-bold ${
                    !isMuted ? 'bg-emerald-600 text-white' : 'bg-stone-700 text-stone-400'
                  }`}
                >
                  {!isMuted ? 'LIGADO' : 'MUDO'}
                </button>
              </div>

              <div className="pt-2">
                <div className="flex justify-between text-xs text-stone-400 mb-1">
                  <span>Volume Geral</span>
                  <span>{Math.round(volume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={volume}
                  onChange={e => onVolumeChange(parseFloat(e.target.value))}
                  className="w-full h-2 bg-stone-700 rounded-lg appearance-none cursor-pointer accent-amber-500"
                />
              </div>

              {/* SNES S-DSP Stereo Echo & Ultra Synth Control */}
              <div className="pt-3 mt-1 border-t border-stone-700/70 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <div className="text-stone-200 font-medium text-xs">
                      Eco S-DSP (Super Nintendo)
                    </div>
                    <div className="text-[10px] text-stone-400">
                      Motor 128-Bit Quad + Full HD · 112 instrumentais · 64 wavetables 512h · 512 vozes · 7 Perfis DSP
                    </div>
                    {extensionsState && !isExtensionEnabled(extensionsState.states, 'snes_dsp_64bit') && (
                      <div className="text-[10px] text-amber-300 mt-0.5">
                        Extensão S-DSP 128-Bit Full HD desativada pelo administrador burocrata (modo 8-bit básico ativo).
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={Boolean(extensionsState && !isExtensionEnabled(extensionsState.states, 'snes_dsp_64bit'))}
                    aria-pressed={ultraSynthEnabled}
                    onClick={handleToggleUltraSynth}
                    className={`px-2 py-1 rounded text-[10px] font-bold transition cursor-pointer border disabled:opacity-45 disabled:cursor-not-allowed ${
                      ultraSynthEnabled
                        ? 'bg-amber-600 border-amber-400 text-stone-950'
                        : 'bg-stone-900/80 hover:bg-stone-800 border-stone-700 text-stone-300'
                    }`}
                  >
                    {ultraSynthEnabled ? 'ULTRA SYNTH: ON' : 'ULTRA SYNTH: OFF'}
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5" role="group" aria-label="Eco S-DSP (Super Nintendo)">
                  {(
                    [
                      { id: 'off', label: 'DESLIGADO' },
                      { id: 'classic', label: 'SNES CLÁSSICO' },
                      { id: 'cavern', label: 'CAVERNA' },
                      { id: 'orchestral', label: 'SINFÔNICO' },
                    ] as const
                  ).map(opt => {
                    const active = snesEchoMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => handleSelectSnesEchoMode(opt.id)}
                        className={`px-2 py-1.5 rounded text-[10px] font-bold transition cursor-pointer border ${
                          active
                            ? 'bg-indigo-600 border-indigo-400 text-white shadow-sm shadow-indigo-950'
                            : 'bg-stone-900/80 hover:bg-stone-800 border-stone-700 text-stone-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                <div className="space-y-1">
                  <div className="text-[10px] text-stone-400 font-medium">
                    Perfil de Masterização S-DSP
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5" role="group" aria-label="Perfil de Masterização S-DSP">
                    {(
                      [
                        { id: 'workstation_128bit', label: '128-BIT FULL HD' },
                        { id: 'workstation_64bit', label: '64-BIT ULTRA' },
                        { id: 'workstation_32bit', label: '32-BIT ULTRA' },
                        { id: 'studio_hd', label: 'STUDIO HD' },
                        { id: 'snes_classic', label: 'SNES SPC700' },
                        { id: 'arcade_fm', label: 'ARCADE FM' },
                        { id: 'symphonic_ultra', label: 'SINFÔNICO' },
                      ] as const
                    ).map(opt => {
                      const active = snesSynthProfile === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => handleSelectSnesSynthProfile(opt.id)}
                          className={`px-2 py-1.5 rounded text-[10px] font-bold transition cursor-pointer border ${
                            active
                              ? 'bg-fuchsia-700 border-fuchsia-400 text-white shadow-sm shadow-fuchsia-950'
                              : 'bg-stone-900/80 hover:bg-stone-800 border-stone-700 text-stone-300'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Digital Sound Data Ultra HD Layer (SMT.10.C.1040.7EA & GEW.10.C.1043.7EA) */}
                <div className="pt-3 mt-1 border-t border-stone-700/70 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="min-w-0">
                      <div className="text-stone-100 font-semibold text-xs">
                        Dados Digitais de Som (Ultra HD)
                      </div>
                      <div className="text-[11px] text-stone-400 leading-snug mt-0.5">
                        SMT: {SMT_DIGITAL_FORMATS.join(' · ')} / GEW: {GEW_DIGITAL_FORMATS.join(' · ')}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={Boolean(extensionsState && !isExtensionEnabled(extensionsState.states, 'snes_dsp_64bit'))}
                      aria-pressed={digitalAudioMode !== 'midi_only'}
                      onClick={() =>
                        handleSelectDigitalAudioMode(
                          digitalAudioMode === 'midi_only' ? 'hybrid' : 'midi_only'
                        )
                      }
                      className={`min-h-[40px] px-3 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer border whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed ${
                        digitalAudioMode !== 'midi_only'
                          ? 'bg-emerald-600 border-emerald-400 text-white'
                          : 'bg-stone-900 hover:bg-stone-800 border-stone-700 text-stone-300'
                      }`}
                    >
                      {digitalAudioMode !== 'midi_only'
                        ? 'Ultra HD Ativado'
                        : 'Desativado (Apenas .MIDI)'}
                    </button>
                  </div>

                  <div
                    className="grid grid-cols-1 sm:grid-cols-3 gap-1.5"
                    role="group"
                    aria-label="Modo de Dados Digitais Ultra HD"
                  >
                    {(
                      [
                        { id: 'hybrid', label: 'Ultra HD + .MIDI' },
                        { id: 'digital_only', label: 'Digital Sem .MIDI' },
                        { id: 'midi_only', label: 'Apenas .MIDI' },
                      ] as const
                    ).map((opt) => {
                      const active = digitalAudioMode === opt.id;
                      const isDisabled = Boolean(
                        opt.id !== 'midi_only' &&
                          extensionsState &&
                          !isExtensionEnabled(extensionsState.states, 'snes_dsp_64bit')
                      );
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={isDisabled}
                          aria-pressed={active}
                          onClick={() => handleSelectDigitalAudioMode(opt.id)}
                          className={`min-h-[40px] px-3 py-1.5 rounded-lg text-[11px] font-semibold transition cursor-pointer border whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed ${
                            active
                              ? 'bg-amber-500 border-amber-300 text-stone-950'
                              : 'bg-stone-900 hover:bg-stone-800 border-stone-700 text-stone-300'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <label className="min-h-[40px] px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 border border-stone-700 text-stone-200 text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0">
                      <Upload className="w-3.5 h-3.5 text-amber-400" />
                      <span>Carregar Arquivo Digital</span>
                      <input
                        type="file"
                        accept={ALL_DIGITAL_AUDIO_FORMATS.join(',')}
                        onChange={handleDigitalFileUpload}
                        className="sr-only"
                      />
                    </label>
                    {digitalAssetNotice && (
                      <div className="flex items-center gap-2 min-w-0 flex-1 justify-end">
                        <span className="text-[11px] text-emerald-300 truncate">
                          {digitalAssetNotice}
                        </span>
                        <button
                          type="button"
                          onClick={handleClearDigitalAsset}
                          className="text-[11px] text-stone-400 hover:text-stone-200 underline cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Padrão
                        </button>
                      </div>
                    )}
                  </div>
                  {digitalAssetError && (
                    <p className="text-[11px] text-red-300">{digitalAssetError}</p>
                  )}
                  <div className="text-[11px] text-stone-400 leading-snug">
                    {repoHdAssets.length > 0 ? (
                      <span className="text-emerald-300 font-medium">
                        Modo HD ativo automaticamente por faixa:{' '}
                        {repoHdAssets.map((a) => `${a.folder}/${a.fileName}`).join(', ')}
                      </span>
                    ) : (
                      <span>
                        Pastas automáticas (mesmo nome do .midi): spcLevels, brrLevels, sf2Levels, xaLevels, strLevels, datLevels, pakLevels, isoLevels, vbLevels, seqLevels e vhLevels
                        {repoLoadedCount > 0 ? ` · ${repoLoadedCount} faixa(s) detectada(s)` : ''}.
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Sonic 2 Style Sound Test */}
              {selectedSoundItem && (
                <div className="pt-3 mt-1 border-t border-stone-700/70 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <Disc3 className={`w-4 h-4 text-cyan-400 shrink-0 ${soundTestPlayingId ? 'animate-spin' : ''}`} />
                      <span className="font-['Press_Start_2P',monospace] text-[10px] text-cyan-300">
                        SOUND TEST
                      </span>
                      <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-cyan-950/90 border border-cyan-500/40 text-cyan-200">
                        ESTILO SONIC 2
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSoundTestListOpen(prev => !prev)}
                      className="text-[10px] font-mono text-amber-300 hover:text-amber-200 underline cursor-pointer"
                    >
                      {soundTestListOpen ? 'Ocultar lista' : `Ver todas (${soundTestCatalog.length})`}
                    </button>
                  </div>

                  {isMuted && (
                    <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-red-950/60 border border-red-500/50 text-[10px] text-red-200">
                      <span>Som geral está no MUDO — ative para ouvir a prévia.</span>
                      <button
                        type="button"
                        onClick={onToggleMute}
                        className="px-2 py-0.5 rounded bg-red-700 hover:bg-red-600 text-white font-bold shrink-0 cursor-pointer"
                      >
                        Ativar Som
                      </button>
                    </div>
                  )}

                  {/* Classic Sonic 2 Hex Counter Deck */}
                  <div className="bg-stone-950/85 border border-cyan-500/40 rounded-lg p-2.5 space-y-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label="Música anterior no Sound Test"
                        onClick={() => setSoundTestIdx(prev => stepSoundTestIndex(prev, -1))}
                        className="p-1.5 rounded bg-stone-800 hover:bg-stone-700 border border-stone-600 text-cyan-200 cursor-pointer shrink-0"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>

                      <div className="px-2.5 py-1.5 rounded bg-black border border-amber-500/60 font-['Press_Start_2P',monospace] text-xs text-amber-300 tracking-wider shrink-0 shadow-inner">
                        *{selectedSoundItem.entry.code}
                      </div>

                      <button
                        type="button"
                        aria-label="Próxima música no Sound Test"
                        onClick={() => setSoundTestIdx(prev => stepSoundTestIndex(prev, 1))}
                        className="p-1.5 rounded bg-stone-800 hover:bg-stone-700 border border-stone-600 text-cyan-200 cursor-pointer shrink-0"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>

                      <div className="min-w-0 flex-1 pl-1">
                        <div className="font-bold text-stone-100 text-xs truncate">
                          {selectedSoundItem.entry.label}
                        </div>
                        <div className="text-[10px] text-stone-400 truncate flex items-center gap-1.5">
                          <span className="uppercase font-mono text-cyan-300">
                            {selectedSoundItem.source === 'midi'
                              ? '.MID'
                              : selectedSoundItem.source === 'chiptune'
                              ? '8-BIT'
                              : 'FANFARRA'}
                            {selectedSoundItem.hasDigitalHd
                              ? ` + ${selectedSoundItem.digitalFormats.join('/').toUpperCase()} HD`
                              : ''}
                          </span>
                          {selectedSoundItem.bpm ? (
                            <span className="font-mono text-stone-400">
                              · {selectedSoundItem.bpm} BPM · {formatSoundTestDuration(selectedSoundItem.durationSec)}
                            </span>
                          ) : (
                            <span className="truncate">· {selectedSoundItem.entry.subtitle}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <select
                        aria-label="Selecionar faixa do Sound Test"
                        value={soundTestIdx}
                        onChange={e => handlePlaySoundTestItem(Number(e.target.value))}
                        className="flex-1 min-w-0 px-2 py-1.5 rounded bg-stone-900 border border-stone-700 text-[11px] text-stone-200 font-mono focus:border-cyan-400 focus:outline-none cursor-pointer"
                      >
                        {soundTestCatalog.map(item => (
                          <option key={item.entry.code} value={item.entry.index}>
                            *{item.entry.code} — {item.entry.label} ({item.source === 'midi' ? '.MID' : item.source === 'chiptune' ? '8-BIT' : 'SFX'}{item.hasDigitalHd ? ` + ${item.digitalFormats.join('/').toUpperCase()} HD` : ''})
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() => handlePlaySoundTestItem(soundTestIdx)}
                        className="px-2.5 py-1.5 rounded bg-cyan-600 hover:bg-cyan-500 text-white font-['Press_Start_2P',monospace] text-[9px] flex items-center gap-1.5 cursor-pointer shrink-0 shadow"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        <span>TOCAR</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleStopSoundTest}
                        className="px-2.5 py-1.5 rounded bg-stone-700 hover:bg-stone-600 text-stone-100 font-['Press_Start_2P',monospace] text-[9px] flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <Square className="w-3 h-3 fill-current" />
                        <span>PARAR</span>
                      </button>
                    </div>

                    {soundTestPlayingId && (
                      <div className="text-[10px] font-mono text-emerald-300 flex items-center justify-between gap-2 pt-0.5">
                        <span>
                          Reproduzindo agora{!musicEnabled ? ' (prévia ativa com música de fundo desligada)' : '...'}
                        </span>
                        <span className="text-stone-400 shrink-0">Restaura ao fechar</span>
                      </div>
                    )}

                    {soundTestListOpen && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 max-h-44 overflow-y-auto pt-1.5 border-t border-stone-800">
                        {soundTestCatalog.map(item => {
                          const entryId =
                            item.entry.kind === 'music' ? item.entry.track : item.entry.jingleId;
                          const isSelected = item.entry.index === soundTestIdx;
                          const isPlaying = soundTestPlayingId === entryId;
                          return (
                            <button
                              key={item.entry.code}
                              type="button"
                              onClick={() => handlePlaySoundTestItem(item.entry.index)}
                              className={`px-2 py-1.5 rounded text-left text-[11px] flex items-center justify-between gap-1.5 transition cursor-pointer border ${
                                isPlaying
                                  ? 'bg-cyan-950/85 border-cyan-400 text-cyan-100'
                                  : isSelected
                                  ? 'bg-stone-800 border-amber-500/70 text-amber-100'
                                  : 'bg-stone-900/75 hover:bg-stone-800 border-stone-800 text-stone-300'
                              }`}
                            >
                              <span className="truncate font-medium">
                                <span className="font-mono text-amber-300 mr-1">*{item.entry.code}</span>
                                {item.entry.label}
                              </span>
                              <span className="text-[9px] font-mono text-cyan-300 shrink-0">
                                {item.source === 'midi' ? '.MID' : item.source === 'chiptune' ? '8-BIT' : 'SFX'}
                                {item.hasDigitalHd ? `+${item.digitalFormats.join('').toUpperCase()}` : ''}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Multi-Folder Detected Audio Scanner & Tester (.MID, .MIDI, .SPC, .NSF, .M3U, .BRR, etc.) */}
                    <div className="pt-2.5 mt-1.5 border-t border-stone-800 space-y-2">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div>
                          <div className="text-[10px] font-mono text-emerald-300 font-semibold">
                            SONS DETECTADOS NAS PASTAS ({filteredMultiFolderCatalog.length}/{combinedMultiFolderCatalog.length})
                          </div>
                          <div className="text-[10px] text-stone-400">
                            Detecta .mid, .midi, .spc, .nsf, .m3u, .brr, .sf2 e outros em todas as pastas
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <label className="px-2 py-1 rounded bg-stone-800 hover:bg-stone-700 border border-stone-600 text-stone-200 text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap">
                            <FolderOpen className="w-3 h-3 text-amber-400" />
                            <span>Escanear Pasta</span>
                            <input
                              type="file"
                              multiple
                              {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
                              onChange={handleScanAudioFolderOrFiles}
                              className="sr-only"
                            />
                          </label>
                          <label className="px-2 py-1 rounded bg-stone-800 hover:bg-stone-700 border border-stone-600 text-stone-200 text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap">
                            <Upload className="w-3 h-3 text-cyan-400" />
                            <span>Arquivos</span>
                            <input
                              type="file"
                              multiple
                              accept={ALL_REPO_TESTABLE_AUDIO_FORMATS.join(',')}
                              onChange={handleScanAudioFolderOrFiles}
                              className="sr-only"
                            />
                          </label>
                        </div>
                      </div>

                      {detectedAudioFolders.length > 0 && (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => setSelectedAudioFolder('ALL')}
                            className={`px-2 py-0.5 rounded text-[10px] font-mono border cursor-pointer transition ${
                              selectedAudioFolder === 'ALL'
                                ? 'bg-cyan-700 border-cyan-400 text-white font-bold'
                                : 'bg-stone-900 border-stone-700 text-stone-300 hover:bg-stone-800'
                            }`}
                          >
                            Todas ({combinedMultiFolderCatalog.length})
                          </button>
                          {detectedAudioFolders.map((folderName) => {
                            const count = combinedMultiFolderCatalog.filter(
                              (item) => item.folder === folderName
                            ).length;
                            const active = selectedAudioFolder === folderName;
                            return (
                              <button
                                key={folderName}
                                type="button"
                                onClick={() => setSelectedAudioFolder(folderName)}
                                className={`px-2 py-0.5 rounded text-[10px] font-mono border cursor-pointer transition ${
                                  active
                                    ? 'bg-emerald-700 border-emerald-400 text-white font-bold'
                                    : 'bg-stone-900 border-stone-700 text-stone-300 hover:bg-stone-800'
                                }`}
                              >
                                {folderName} ({count})
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {folderScanNotice && (
                        <div className="text-[10px] text-cyan-300 font-mono">{folderScanNotice}</div>
                      )}

                      {filteredMultiFolderCatalog.length > 0 && (
                        <div className="space-y-1 max-h-48 overflow-y-auto">
                          {filteredMultiFolderCatalog.map((aItem) => {
                            const isPlayingFile = soundTestPlayingId === aItem.id;
                            return (
                              <div
                                key={aItem.id}
                                className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded border text-[11px] ${
                                  isPlayingFile
                                    ? 'bg-emerald-950/60 border-emerald-400 text-emerald-100'
                                    : 'bg-stone-900/80 border-stone-800 text-stone-200'
                                }`}
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="font-medium truncate flex items-center gap-1.5">
                                    <span
                                      className={`px-1 py-0.5 rounded text-[9px] font-mono uppercase shrink-0 ${
                                        aItem.kind === 'midi'
                                          ? 'bg-cyan-950 border border-cyan-500/50 text-cyan-200'
                                          : 'bg-emerald-950 border border-emerald-500/50 text-emerald-200'
                                      }`}
                                    >
                                      {aItem.ext}
                                    </span>
                                    <span className="truncate">
                                      {aItem.folder}/{aItem.fileName}
                                    </span>
                                  </div>
                                  <div className="text-[10px] text-stone-400 truncate mt-0.5">
                                    {aItem.title} · {aItem.subtitle}
                                    {aItem.mappedTrack ? ` · Faixa: ${aItem.mappedTrack}` : ''}
                                  </div>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => handlePlayUnifiedAudioItem(aItem)}
                                    className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                                  >
                                    <Play className="w-2.5 h-2.5 fill-current" />
                                    <span>Testar</span>
                                  </button>
                                  {aItem.digitalEntry && aItem.sampleCount > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => handlePreviewUnifiedAudioSample(aItem)}
                                      className="px-2 py-1 rounded bg-stone-800 hover:bg-stone-700 border border-stone-600 text-stone-200 text-[10px] font-medium cursor-pointer"
                                      title="Ouvir amostra PCM decodificada"
                                    >
                                      Amostra
                                    </button>
                                  )}
                                  {getUnifiedAudioItemDownloadBytes(aItem) && (
                                    <button
                                      type="button"
                                      onClick={() => handleDownloadUnifiedAudioItem(aItem)}
                                      className="px-2 py-1 rounded bg-stone-800 hover:bg-stone-700 border border-stone-600 text-amber-300 text-[10px] font-medium inline-flex items-center gap-1 cursor-pointer"
                                      title={`Baixar ${aItem.fileName}`}
                                    >
                                      <Download className="w-2.5 h-2.5" />
                                      <span>Baixar</span>
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Dificuldade do Jogo */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <ShieldAlert className="w-4 h-4 text-amber-400" />
              <h3 className="font-['Press_Start_2P',monospace] text-[11px] text-stone-200">
                SELECIONAR DIFICULDADE
              </h3>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => onSelectDifficulty('easy')}
                className={`p-3 rounded-lg border font-medium text-left transition flex flex-col justify-between ${
                  difficulty === 'easy'
                    ? 'bg-emerald-950/80 border-emerald-500 text-white ring-2 ring-emerald-500/50'
                    : 'bg-stone-800/80 hover:bg-stone-700/80 border-stone-700 text-stone-300'
                }`}
              >
                <div>
                  <div className="flex items-center gap-1.5 font-bold text-emerald-400 text-xs">
                    <span>🌱 Fácil</span>
                  </div>
                  <p className="text-[10px] text-stone-300 mt-1 leading-snug">
                    5 vidas, começa como Super Mario e +80s de tempo.
                  </p>
                </div>
                {difficulty === 'easy' && (
                  <span className="mt-2 text-[9px] font-['Press_Start_2P',monospace] text-emerald-300">
                    SELECIONADO
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => onSelectDifficulty('normal')}
                className={`p-3 rounded-lg border font-medium text-left transition flex flex-col justify-between ${
                  difficulty === 'normal'
                    ? 'bg-amber-950/80 border-amber-500 text-white ring-2 ring-amber-500/50'
                    : 'bg-stone-800/80 hover:bg-stone-700/80 border-stone-700 text-stone-300'
                }`}
              >
                <div>
                  <div className="flex items-center gap-1.5 font-bold text-amber-400 text-xs">
                    <span>⭐ Normal</span>
                  </div>
                  <p className="text-[10px] text-stone-300 mt-1 leading-snug">
                    3 vidas, Mario pequeno inicial e tempo padrão original.
                  </p>
                </div>
                {difficulty === 'normal' && (
                  <span className="mt-2 text-[9px] font-['Press_Start_2P',monospace] text-amber-300">
                    SELECIONADO
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => onSelectDifficulty('hard')}
                className={`p-3 rounded-lg border font-medium text-left transition flex flex-col justify-between ${
                  difficulty === 'hard'
                    ? 'bg-red-950/80 border-red-500 text-white ring-2 ring-red-500/50'
                    : 'bg-stone-800/80 hover:bg-stone-700/80 border-stone-700 text-stone-300'
                }`}
              >
                <div>
                  <div className="flex items-center gap-1.5 font-bold text-red-400 text-xs">
                    <span>🔥 Difícil</span>
                  </div>
                  <p className="text-[10px] text-stone-300 mt-1 leading-snug">
                    Apenas 1 vida, sem margem para erro e relógio acelerado.
                  </p>
                </div>
                {difficulty === 'hard' && (
                  <span className="mt-2 text-[9px] font-['Press_Start_2P',monospace] text-red-300">
                    SELECIONADO
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Resolução e Escala da Tela */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <Monitor className="w-4 h-4 text-amber-400" />
              <h3 className="font-['Press_Start_2P',monospace] text-[11px] text-stone-200">
                RESOLUÇÃO / ESCALA DA TELA
              </h3>
            </div>
            <div className="bg-stone-800/60 p-3 rounded-lg border border-stone-800 space-y-3">
              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-stone-300 font-medium">Escala do Canvas</span>
                  <span className="text-amber-400 font-mono font-bold">
                    {resolutionScale === 'fit' ? 'Ajustar à Tela (4:3)' : `${resolutionScale} (${resolutionScale === '0.5x' ? '128x120' : resolutionScale === '0.75x' ? '192x180' : resolutionScale === '1x' ? '256x240 NATIVO' : resolutionScale === '1.25x' ? '320x300' : resolutionScale === '1.5x' ? '384x360' : '512x480 2X'})`}
                  </span>
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5 text-[10px] font-mono">
                  {(['0.5x', '0.75x', '1x', '1.25x', '1.5x', '2x', 'fit'] as ResolutionScale[]).map(scale => (
                    <button
                      key={scale}
                      type="button"
                      onClick={() => onSelectResolution(scale)}
                      className={`py-1.5 px-1 rounded text-center transition font-bold ${
                        resolutionScale === scale
                          ? 'bg-amber-600 text-white shadow-md'
                          : 'bg-stone-900 hover:bg-stone-700 text-stone-300 border border-stone-700'
                      }`}
                    >
                      {scale.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              {/* Graphics Quality Selector (Clássico / HD / ULTRA HD) */}
              {onSelectGraphicsQuality && (
                <div className="pt-2 border-t border-stone-700/60">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-stone-200 font-medium">Qualidade Gráfica</span>
                    <span className="text-cyan-300 font-mono font-bold">
                      {graphicsQuality === 'ultrahd'
                        ? 'ULTRA HD (2048×1920 · 8X · Scale8x)'
                        : graphicsQuality === 'hd'
                        ? 'HD (1024×960 · 4X · Scale4x)'
                        : 'CLÁSSICO (256×240 · 1X)'}
                    </span>
                  </div>
                  {extensionsState && !isExtensionEnabled(extensionsState.states, 'hd_ultrahd_render') && (
                    <div className="mb-2 px-2.5 py-1.5 rounded bg-amber-950/55 border border-amber-500/45 text-[10px] text-amber-200">
                      Extensão Renderização HD/ULTRA HD desativada pelo administrador burocrata (travado em 256×240 Clássico).
                    </div>
                  )}
                  <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono">
                    {(
                      [
                        { id: 'classic', label: 'CLÁSSICO', sub: '256×240' },
                        { id: 'hd', label: 'HD', sub: '1024×960 · 4x' },
                        { id: 'ultrahd', label: 'ULTRA HD', sub: '2048×1920 · 8x' },
                      ] as const
                    ).map(opt => {
                      const hdDisabled = Boolean(
                        opt.id !== 'classic' &&
                          extensionsState &&
                          !isExtensionEnabled(extensionsState.states, 'hd_ultrahd_render')
                      );
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={hdDisabled}
                          onClick={() => onSelectGraphicsQuality(opt.id)}
                          className={`py-1.5 px-2 rounded text-center transition font-bold cursor-pointer border disabled:opacity-40 disabled:cursor-not-allowed ${
                            graphicsQuality === opt.id
                              ? opt.id === 'ultrahd'
                                ? 'bg-cyan-600 border-cyan-300 text-white shadow-md'
                                : opt.id === 'hd'
                                ? 'bg-emerald-600 border-emerald-300 text-white shadow-md'
                                : 'bg-amber-600 border-amber-300 text-white shadow-md'
                              : 'bg-stone-900 hover:bg-stone-700 text-stone-300 border-stone-700'
                          }`}
                        >
                          <div>{opt.label}</div>
                          <div className="text-[9px] opacity-80 font-normal">{opt.sub}</div>
                        </button>
                      );
                    })}
                  </div>
                  {onToggleSharpHdContours && (
                    <div className="flex items-center justify-between gap-2 mt-2 pt-2 border-t border-stone-700/40">
                      <div>
                        <div className="text-xs font-medium text-stone-200">
                          Desenho Definido &amp; Detalhes HD
                        </div>
                        <div className="text-[10px] text-stone-400">
                          Scale4x/8x, brilho em canos, blocos, gelo, lava, grama animada, portais e projeções vetoriais
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={
                          graphicsQuality === 'classic' ||
                          Boolean(
                            extensionsState &&
                              !isExtensionEnabled(extensionsState.states, 'hd_ultrahd_render')
                          )
                        }
                        onClick={onToggleSharpHdContours}
                        className={`px-3 py-1 rounded text-[11px] font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0 ${
                          sharpHdContours && graphicsQuality !== 'classic'
                            ? 'bg-cyan-600 text-white'
                            : 'bg-stone-700 text-stone-400'
                        }`}
                      >
                        {sharpHdContours && graphicsQuality !== 'classic' ? 'ATIVO' : 'DESATIVO'}
                      </button>
                    </div>
                  )}
                  <p className="text-[10px] text-stone-400 mt-1">
                    HD e ULTRA HD usam Scale4x/8x, resolução interna nativa até 4K (4096×3840), detalhes vetoriais em tiles e iluminação dinâmica por bioma.
                  </p>
                </div>
              )}

              {/* CRT Scanlines toggle */}
              <div className="flex items-center justify-between pt-2 border-t border-stone-700/60">
                <div>
                  <div className="font-medium text-stone-200">Filtro de TV CRT / Scanlines</div>
                  <div className="text-[10px] text-stone-400">Linhas de varredura e brilho vintage</div>
                </div>
                <button
                  type="button"
                  onClick={onToggleCrt}
                  className={`px-3 py-1 rounded text-[11px] font-bold cursor-pointer ${
                    crtFilter ? 'bg-amber-600 text-white' : 'bg-stone-700 text-stone-400'
                  }`}
                >
                  {crtFilter ? 'ATIVO' : 'DESATIVO'}
                </button>
              </div>

              {/* Fullscreen Mode Toggle (Stage-only) */}
              {onToggleFullscreen && (
                <div className="flex items-center justify-between pt-2 border-t border-stone-700/60">
                  <div>
                    <div className="font-medium text-stone-200">Tela Cheia (Apenas Cenário do Jogo)</div>
                    <div className="text-[10px] text-stone-400">Expande somente o cenário do jogo para ocupar toda a tela, ocultando barras externas</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onToggleFullscreen();
                    }}
                    className={`px-3 py-1.5 rounded text-[11px] font-bold flex items-center gap-1.5 cursor-pointer ${
                      isFullscreen
                        ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                        : 'bg-amber-600 hover:bg-amber-500 text-white'
                    }`}
                  >
                    {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                    <span>{isFullscreen ? 'SAIR' : 'ATIVAR'}</span>
                  </button>
                </div>
              )}

              {/* Mobile Touch Overlay Mode Toggle */}
              {onToggleTouchOverlay && (
                <div className="flex items-center justify-between pt-2 border-t border-stone-700/60">
                  <div>
                    <div className="font-medium text-stone-200">Controles Táteis no Mobile</div>
                    <div className="text-[10px] text-stone-400">D-pad e botões A/B translúcidos sobre o canvas</div>
                  </div>
                  <button
                    type="button"
                    onClick={onToggleTouchOverlay}
                    className={`px-3 py-1 rounded text-[11px] font-bold cursor-pointer ${
                      touchOverlayOnCanvas ? 'bg-emerald-600 text-white' : 'bg-stone-700 text-stone-300'
                    }`}
                  >
                    {touchOverlayOnCanvas ? 'SOBREPOSTO' : 'ABAIXO'}
                  </button>
                </div>
              )}

              {/* Local 2-Player Co-op Section */}
              {onToggleLocalCoop && (
                <div className="pt-2 border-t border-stone-700/60">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="font-medium text-emerald-300 flex items-center gap-1.5">
                        <Gamepad2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span>Co-op Local (2 Jogadores)</span>
                      </div>
                      <div className="text-[10px] text-stone-400">
                        Mesmo teclado: P1 WASD + Espaço/ShiftE • P2 Setas + Enter/ShiftD
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={onToggleLocalCoop}
                      className={`px-3 py-1 rounded text-[11px] font-bold cursor-pointer shrink-0 ${
                        localCoopEnabled ? 'bg-emerald-600 text-white' : 'bg-stone-700 text-stone-300'
                      }`}
                    >
                      {localCoopEnabled ? 'ATIVO' : 'DESATIVO'}
                    </button>
                  </div>
                </div>
              )}

              {/* Smart TV Mode Section */}
              {onToggleSmartTvMode && (
                <div className="pt-2 border-t border-stone-700/60 space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="font-medium text-sky-300 flex items-center gap-1.5">
                        <Tv className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                        <span>Modo Smart TV (Controle Remoto)</span>
                      </div>
                      <div className="text-[10px] text-stone-400">
                        Margem anti-corte (overscan), foco D-Pad nos menus e teclas de controle de TV
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={onToggleSmartTvMode}
                      className={`px-3 py-1 rounded text-[11px] font-bold cursor-pointer shrink-0 ${
                        smartTvMode ? 'bg-sky-600 text-white' : 'bg-stone-700 text-stone-300'
                      }`}
                    >
                      {smartTvMode ? 'ATIVO' : 'DESATIVO'}
                    </button>
                  </div>

                  {smartTvMode && onToggleSmartTvJumpWithUp && (
                    <div className="flex items-center justify-between gap-3 pl-4 border-l-2 border-sky-700/60">
                      <div>
                        <div className="text-[11px] font-medium text-stone-200">
                          Pular com Seta ▲ (Controles de 5 botões)
                        </div>
                        <div className="text-[10px] text-stone-400">
                          Permite pular com ▲ além do botão OK / Enter / Vermelho
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={onToggleSmartTvJumpWithUp}
                        className={`px-2.5 py-1 rounded text-[10px] font-bold cursor-pointer shrink-0 ${
                          smartTvJumpWithUp ? 'bg-emerald-600 text-white' : 'bg-stone-700 text-stone-300'
                        }`}
                      >
                        {smartTvJumpWithUp ? 'ATIVO' : 'DESATIVO'}
                      </button>
                    </div>
                  )}

                  {smartTvMode && onToggleSmartTvAutoRun && (
                    <div className="flex items-center justify-between gap-3 pl-4 border-l-2 border-sky-700/60">
                      <div>
                        <div className="text-[11px] font-medium text-stone-200">
                          Corrida Automática na TV
                        </div>
                        <div className="text-[10px] text-stone-400">
                          Corre automaticamente ao andar (útil para controles sem botão extra de corrida)
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={onToggleSmartTvAutoRun}
                        className={`px-2.5 py-1 rounded text-[10px] font-bold cursor-pointer shrink-0 ${
                          smartTvAutoRun ? 'bg-amber-600 text-white' : 'bg-stone-700 text-stone-300'
                        }`}
                      >
                        {smartTvAutoRun ? 'ATIVO' : 'DESATIVO'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Sonic-style Debug Mode Toggle */}
              {onToggleDebugMode && (
                <div className="flex items-center justify-between pt-2 border-t border-stone-700/60 gap-3">
                  <div>
                    <div className="font-medium text-cyan-300 flex items-center gap-1.5">
                      <Bug className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                      <span>Modo Debug (Sonic)</span>
                    </div>
                    <div className="text-[10px] text-stone-400">
                      Pontos viram coordenadas X/Y; pressione B para inserir itens manualmente
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onToggleDebugMode}
                    className={`px-3 py-1 rounded text-[11px] font-bold cursor-pointer shrink-0 ${
                      isDebugMode ? 'bg-cyan-600 text-white' : 'bg-stone-700 text-stone-300'
                    }`}
                  >
                    {isDebugMode ? 'ATIVO' : 'DESATIVO'}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Controls Reference */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <Keyboard className="w-4 h-4 text-amber-400" />
              <h3 className="font-['Press_Start_2P',monospace] text-[11px] text-stone-200">
                COMANDOS DO TECLADO
              </h3>
            </div>
            <div className="grid grid-cols-2 gap-2 text-stone-300 bg-stone-800/60 p-3 rounded-lg border border-stone-800 text-xs">
              <div>
                <span className="font-bold text-amber-400">Setas / W A S D</span>
                <p className="text-[10px] text-stone-400">Mover / Agachar / Entrar no Cano</p>
              </div>
              <div>
                <span className="font-bold text-amber-400">Espaço / Z / W</span>
                <p className="text-[10px] text-stone-400">Pular (segure para pular alto)</p>
              </div>
              <div>
                <span className="font-bold text-amber-400">Shift / X / K</span>
                <p className="text-[10px] text-stone-400">Correr / Lançar Bola de Fogo</p>
              </div>
              <div>
                <span className="font-bold text-amber-400">C / Q</span>
                <p className="text-[10px] text-stone-400">Pulo Carpado (Spin Jump / Desmontar Yoshi)</p>
              </div>
              <div>
                <span className="font-bold text-amber-400">V / Tab</span>
                <p className="text-[10px] text-stone-400">Select (Usar Power-Up da Carteira / Sair de fase já passada com Pausa)</p>
              </div>
              <div>
                <span className="font-bold text-amber-400">P / Esc</span>
                <p className="text-[10px] text-stone-400">Pausar jogo</p>
              </div>
            </div>
          </div>

          {/* Smart TV Remote Reference */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <Tv className="w-4 h-4 text-sky-400" />
              <h3 className="font-['Press_Start_2P',monospace] text-[11px] text-sky-300">
                CONTROLE REMOTO (SMART TV)
              </h3>
            </div>
            <div className="grid grid-cols-2 gap-2 text-stone-300 bg-sky-950/35 p-3 rounded-lg border border-sky-700/50 text-xs">
              <div>
                <span className="font-bold text-sky-300">Direcional (◀ ▶ ▼) ou 4/6/8</span>
                <p className="text-[10px] text-stone-400">Andar, agachar e entrar em canos</p>
              </div>
              <div>
                <span className="font-bold text-sky-300">OK / Enter / Vermelho / ▲*</span>
                <p className="text-[10px] text-stone-400">Pular (*▲ ativo no Modo Smart TV)</p>
              </div>
              <div>
                <span className="font-bold text-sky-300">Azul / Verde / Amarelo / Ch+ / 0</span>
                <p className="text-[10px] text-stone-400">Correr, bola de fogo e cauda/capa</p>
              </div>
              <div>
                <span className="font-bold text-sky-300">Voltar / Return / Play-Pause</span>
                <p className="text-[10px] text-stone-400">Pausar, continuar ou fechar janelas</p>
              </div>
            </div>
          </div>

          {/* Classificação Etária (-18 / Princesa Peach & Power-Up Seguro) */}
          {(onSelectAgeChoice || onToggleReplaceFemboyWithPeach) && (
            <div className="bg-pink-950/30 border border-pink-500/45 rounded-lg p-3.5 space-y-3">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="w-4 h-4 text-pink-300 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="font-['Press_Start_2P',monospace] text-[10px] text-pink-200">
                    CLASSIFICAÇÃO ETÁRIA &amp; MODO LIVRE (-18)
                  </div>
                  <div className="text-[10px] text-stone-300 mt-1 leading-relaxed">
                    Quando o modo para menores de 18 anos está ativo, &quot;Princesa Femboy&quot; é substituída por &quot;Princesa Peach&quot;, expressões sugestivas são filtradas e o power-up Femboy fica desativado.
                  </div>
                </div>
              </div>

              {onSelectAgeChoice && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectAgeChoice('under18')}
                    className={`px-2.5 py-2 rounded-lg border text-[11px] font-bold transition cursor-pointer ${
                      ageChoice === 'under18'
                        ? 'bg-emerald-700 border-emerald-400 text-white shadow'
                        : 'bg-stone-900 border-stone-700 text-stone-300 hover:bg-stone-800'
                    }`}
                  >
                    Menor de 18 anos (-18)
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectAgeChoice('adult18plus')}
                    className={`px-2.5 py-2 rounded-lg border text-[11px] font-bold transition cursor-pointer ${
                      ageChoice === 'adult18plus'
                        ? 'bg-amber-700 border-amber-400 text-white shadow'
                        : 'bg-stone-900 border-stone-700 text-stone-300 hover:bg-stone-800'
                    }`}
                  >
                    18 anos ou mais (18+)
                  </button>
                </div>
              )}

              {onToggleReplaceFemboyWithPeach && (
                <div className="flex items-center justify-between gap-3 pt-1 border-t border-pink-500/20">
                  <span className="text-[11px] text-pink-100 font-medium">
                    Substituir &quot;Princesa Femboy&quot; por &quot;Princesa Peach&quot; e desativar power-up Femboy
                  </span>
                  <button
                    type="button"
                    onClick={() => onToggleReplaceFemboyWithPeach(!replaceFemboyWithPeach)}
                    disabled={ageChoice === 'under18'}
                    className={`px-3 py-1.5 rounded-lg text-[10px] font-['Press_Start_2P',monospace] shrink-0 transition ${
                      ageChoice === 'under18'
                        ? 'bg-emerald-800 text-emerald-200 border border-emerald-500/60 cursor-not-allowed'
                        : replaceFemboyWithPeach
                        ? 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer'
                        : 'bg-stone-700 hover:bg-stone-600 text-stone-200 cursor-pointer'
                    }`}
                  >
                    {ageChoice === 'under18' || replaceFemboyWithPeach ? 'ATIVO' : 'DESAT.'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Universal Idioma & Tradutor de Voz ao Vivo */}
          <div className="bg-sky-950/35 border border-sky-500/45 rounded-lg p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <Languages className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="font-bold text-sky-300 text-xs">
                    Idioma Universal &amp; Tradutor de Voz
                  </div>
                  <div className="text-[10px] text-stone-300 mt-0.5">
                    Traduza automaticamente menus e textos do jogo ou converse com tradução de fala ao vivo.
                  </div>
                </div>
              </div>
              {onOpenLiveTranslator && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenLiveTranslator();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold shrink-0 cursor-pointer whitespace-nowrap"
                >
                  Tradutor de Voz
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={languageFilter}
                onChange={(e) => setLanguageFilter(e.target.value)}
                placeholder="Buscar idioma (ex: Japanese, Arabic, Zulu)..."
                aria-label="Filtrar idiomas disponíveis"
                className="flex-1 min-w-[160px] px-2.5 py-1 rounded-lg bg-stone-950 border border-stone-700/80 text-stone-100 text-[11px] placeholder:text-stone-500 focus:outline-none focus-visible:ring-1 focus-visible:ring-sky-400"
              />
              <button
                type="button"
                onClick={() => detectAndSetBrowserLanguage()}
                className="px-2.5 py-1 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-600 text-stone-200 text-[10px] font-bold cursor-pointer whitespace-nowrap"
              >
                Auto (Navegador)
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={languageCode}
                onChange={(e) => setLanguageCode(e.target.value)}
                aria-label="Selecionar idioma do jogo"
                data-no-translate="true"
                className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-lg bg-stone-950 border border-stone-700 text-stone-100 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                {!supportedLanguages.some((l) => l.code === languageCode) && (
                  <option value={languageCode}>
                    {languageMeta.label}
                  </option>
                )}
                {supportedLanguages
                  .filter((lang) => {
                    const q = languageFilter.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      lang.label.toLowerCase().includes(q) ||
                      lang.nativeName.toLowerCase().includes(q) ||
                      lang.code.toLowerCase().includes(q)
                    );
                  })
                  .map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.label}
                    </option>
                  ))}
              </select>
              {isTranslating && (
                <span className="text-[10px] font-mono text-sky-300">
                  Traduzindo jogo...
                </span>
              )}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const val = customLanguageInput.trim();
                if (!val) return;
                setLanguageCode(val);
                setCustomLanguageInput('');
              }}
              className="flex items-center gap-2 pt-0.5"
            >
              <input
                type="text"
                value={customLanguageInput}
                onChange={(e) => setCustomLanguageInput(e.target.value)}
                placeholder="Outro idioma / código (ex: eo, qu, catalão)..."
                aria-label="Aplicar qualquer outro idioma personalizado"
                className="flex-1 min-w-[160px] px-2.5 py-1 rounded-lg bg-stone-950/80 border border-stone-700/70 text-stone-100 text-[10px] placeholder:text-stone-500 focus:outline-none focus-visible:ring-1 focus-visible:ring-sky-400"
              />
              <button
                type="submit"
                disabled={!customLanguageInput.trim()}
                className="px-2.5 py-1 rounded-lg bg-sky-700 hover:bg-sky-600 disabled:opacity-40 text-white text-[10px] font-bold cursor-pointer whitespace-nowrap"
              >
                Aplicar Idioma
              </button>
            </form>
            {translationError && (
              <div className="text-[10px] text-amber-300 bg-amber-950/50 border border-amber-600/40 rounded px-2 py-1">
                {translationError}
              </div>
            )}
          </div>

          {/* LGPD & Marco Civil Privacy Controls */}
          {onOpenLegalModal && (
            <div className="bg-emerald-950/35 border border-emerald-500/45 rounded-lg p-3 flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <Scale className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="font-bold text-emerald-300 text-xs">
                    Privacidade, LGPD &amp; Marco Civil da Internet
                  </div>
                  <div className="text-[10px] text-stone-300 mt-0.5">
                    Consulte regras legais, ajuste consentimentos, exporte dados (JSON) ou exclua registros locais/nuvem.
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenLegalModal();
                }}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold shrink-0 cursor-pointer"
              >
                Abrir Painel
              </button>
            </div>
          )}

          {/* Quick Restart */}
          <div className="pt-2 flex justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                onRestart();
                onClose();
              }}
              className="flex-1 py-2.5 rounded-lg bg-red-800 hover:bg-red-700 text-white font-['Press_Start_2P',monospace] text-[10px] flex items-center justify-center gap-2 shadow"
            >
              <RotateCcw className="w-4 h-4" />
              REINICIAR JOGO
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2.5 rounded-lg bg-stone-700 hover:bg-stone-600 text-white font-medium text-xs"
            >
              Fechar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
