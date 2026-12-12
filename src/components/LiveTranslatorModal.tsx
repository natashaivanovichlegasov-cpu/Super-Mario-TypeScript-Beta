/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Languages,
  Mic,
  MicOff,
  Radio,
  Trash2,
  Volume2,
  VolumeX,
  X,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { SUPPORTED_LANGUAGES, getLanguageMeta } from '../game/translator.ts';
import { useUiTranslation } from './UniversalTranslator.tsx';

interface LiveVoiceOption {
  id: string;
  displayName: string;
  gender: string;
  languageCode: string;
  description: string;
}

interface TranscriptEntry {
  id: string;
  kind: 'input' | 'output' | 'system';
  text: string;
  timestamp: number;
}

interface LiveTranslatorModalProps {
  isOpen: boolean;
  onClose: () => void;
}

function resampleFloat32To16kHz(samples: Float32Array, sourceRate: number): Float32Array {
  if (sourceRate === 16000 || sourceRate <= 0) return samples;
  const ratio = sourceRate / 16000;
  const targetLength = Math.max(1, Math.floor(samples.length / ratio));
  const out = new Float32Array(targetLength);
  for (let i = 0; i < targetLength; i++) {
    const srcIdx = i * ratio;
    const idx0 = Math.floor(srcIdx);
    const idx1 = Math.min(samples.length - 1, idx0 + 1);
    const frac = srcIdx - idx0;
    out[i] = samples[idx0] * (1 - frac) + samples[idx1] * frac;
  }
  return out;
}

function float32ToPcm16Base64(samples: Float32Array): string {
  const buffer = new ArrayBuffer(samples.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const CHUNK = 0x4000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

function pcm16Base64ToFloat32(base64: string): Float32Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const out = new Float32Array(new ArrayBuffer(sampleCount * 4));
  for (let i = 0; i < sampleCount; i++) {
    out[i] = view.getInt16(i * 2, true) / 32768;
  }
  return out;
}

export const LiveTranslatorModal: React.FC<LiveTranslatorModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { languageCode: uiLanguageCode } = useUiTranslation();

  const [targetLang, setTargetLang] = useState<string>(() =>
    uiLanguageCode && uiLanguageCode !== 'pt-BR' ? uiLanguageCode : 'en'
  );
  const [voices, setVoices] = useState<LiveVoiceOption[]>([]);
  const [selectedVoice, setSelectedVoice] = useState<string>('');
  const [voicesLoading, setVoicesLoading] = useState<boolean>(false);
  const [voicesError, setVoicesError] = useState<string | null>(null);

  const [sessionState, setSessionState] = useState<'idle' | 'connecting' | 'live'>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [outputMuted, setOutputMuted] = useState<boolean>(false);
  const [micLevel, setMicLevel] = useState<number>(0);
  const [transcripts, setTranscripts] = useState<TranscriptEntry[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const outputMutedRef = useRef<boolean>(outputMuted);

  useEffect(() => {
    outputMutedRef.current = outputMuted;
  }, [outputMuted]);

  const stopPlaybackQueue = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // already ended
      }
    }
    activeSourcesRef.current.clear();
    nextStartTimeRef.current = 0;
  }, []);

  const stopSession = useCallback(() => {
    stopPlaybackQueue();

    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch {
        // ignore
      }
      sourceNodeRef.current = null;
    }
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
    if (inputCtxRef.current) {
      void inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      void outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }
    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'stop' }));
        }
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }

    setMicLevel(0);
    setSessionState('idle');
  }, [stopPlaybackQueue]);

  // Fetch preset voices when modal opens
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setVoicesLoading(true);
    setVoicesError(null);
    fetch('/api/live-translate/voices')
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data?.error || `Falha ao listar vozes (${res.status})`);
        }
        return Array.isArray(data?.voices) ? (data.voices as LiveVoiceOption[]) : [];
      })
      .then((list) => {
        if (!cancelled) {
          setVoices(list);
          setVoicesLoading(false);
        }
      })
      .catch((err: any) => {
        if (!cancelled) {
          setVoicesError(err?.message || 'Não foi possível carregar as vozes.');
          setVoicesLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  // Stop live session if modal closes
  useEffect(() => {
    if (!isOpen) {
      stopSession();
    }
  }, [isOpen, stopSession]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopSession();
    };
  }, [stopSession]);

  const appendTranscript = useCallback((kind: TranscriptEntry['kind'], text: string) => {
    const clean = text.trim();
    if (!clean) return;
    setTranscripts((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.kind === kind && Date.now() - last.timestamp < 3200) {
        const updated = [...prev];
        updated[updated.length - 1] = {
          ...last,
          text: `${last.text} ${clean}`.trim(),
          timestamp: Date.now(),
        };
        return updated.slice(-40);
      }
      return [
        ...prev.slice(-39),
        {
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          kind,
          text: clean,
          timestamp: Date.now(),
        },
      ];
    });
  }, []);

  const scheduleOutputAudio = useCallback((base64Pcm24k: string) => {
    if (outputMutedRef.current) return;
    const ctx = outputCtxRef.current;
    if (!ctx || ctx.state === 'closed') return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const samples = pcm16Base64ToFloat32(base64Pcm24k);
    if (samples.length === 0) return;

    const buffer = ctx.createBuffer(1, samples.length, 24000);
    buffer.copyToChannel(samples, 0);

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);

    const startAt = Math.max(ctx.currentTime, nextStartTimeRef.current);
    src.start(startAt);
    nextStartTimeRef.current = startAt + buffer.duration;

    activeSourcesRef.current.add(src);
    src.onended = () => {
      activeSourcesRef.current.delete(src);
    };
  }, []);

  const startSession = useCallback(async () => {
    if (sessionState !== 'idle') return;
    setErrorMsg(null);
    setSessionState('connecting');

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Captura de microfone não suportada neste navegador.');
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      mediaStreamRef.current = stream;

      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const inputCtx = new AudioCtx({ sampleRate: 16000 });
      const outputCtx = new AudioCtx({ sampleRate: 24000 });
      if (inputCtx.state === 'suspended') await inputCtx.resume();
      if (outputCtx.state === 'suspended') await outputCtx.resume();
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;

      const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const qs = new URLSearchParams({ targetLanguageCode: targetLang });
      if (selectedVoice) {
        qs.set('voiceName', selectedVoice);
      }
      const ws = new WebSocket(`${wsProto}//${window.location.host}/ws/live-translate?${qs.toString()}`);
      wsRef.current = ws;

      const source = inputCtx.createMediaStreamSource(stream);
      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      sourceNodeRef.current = source;
      processorRef.current = processor;

      source.connect(processor);
      processor.connect(inputCtx.destination);

      processor.onaudioprocess = (ev) => {
        const channelData = ev.inputBuffer.getChannelData(0);
        let sumSq = 0;
        for (let i = 0; i < channelData.length; i++) {
          sumSq += channelData[i] * channelData[i];
        }
        const rms = Math.min(1, Math.sqrt(sumSq / channelData.length) * 4.2);
        setMicLevel(rms);

        const activeWs = wsRef.current;
        if (activeWs && activeWs.readyState === WebSocket.OPEN) {
          const resampled = resampleFloat32To16kHz(channelData, inputCtx.sampleRate);
          const audioBase64 = float32ToPcm16Base64(resampled);
          activeWs.send(JSON.stringify({ audio: audioBase64 }));
        }
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'ready') {
            setSessionState('live');
            const langLabel = getLanguageMeta(msg.targetLanguageCode || targetLang).nativeName;
            appendTranscript('system', `Conectado • Traduzindo voz para ${langLabel}`);
          } else if (msg.type === 'input_transcript' && msg.inputTranscript) {
            appendTranscript('input', msg.inputTranscript);
          } else if (msg.type === 'output_transcript' && msg.outputTranscript) {
            appendTranscript('output', msg.outputTranscript);
          } else if (msg.type === 'audio' && msg.audio) {
            scheduleOutputAudio(msg.audio);
          } else if (msg.type === 'interrupted') {
            stopPlaybackQueue();
          } else if (msg.type === 'error') {
            setErrorMsg(msg.error || 'Erro na sessão de tradução de voz.');
            stopSession();
          } else if (msg.type === 'closed') {
            setSessionState('idle');
          }
        } catch {
          // ignore malformed ws message
        }
      };

      ws.onerror = () => {
        setErrorMsg('Falha na conexão WebSocket com o tradutor ao vivo.');
        stopSession();
      };

      ws.onclose = () => {
        if (wsRef.current === ws) {
          stopSession();
        }
      };
    } catch (err: any) {
      setErrorMsg(err?.message || 'Não foi possível iniciar o tradutor de voz.');
      stopSession();
    }
  }, [
    sessionState,
    targetLang,
    selectedVoice,
    appendTranscript,
    scheduleOutputAudio,
    stopPlaybackQueue,
    stopSession,
  ]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="w-full max-w-xl bg-stone-900 border border-stone-700/80 rounded-2xl shadow-2xl overflow-hidden text-stone-100 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-stone-800 bg-stone-950/70">
          <div className="flex items-center gap-2.5 min-w-0">
            <Languages className="w-5 h-5 text-sky-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-['Press_Start_2P',monospace] text-xs sm:text-sm text-sky-300 truncate">
                TRADUTOR DE VOZ AO VIVO
              </h2>
              <p className="text-[11px] text-stone-400 mt-1 truncate">
                Tradução de fala em tempo real para jogar com qualquer idioma
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopSession();
              onClose();
            }}
            aria-label="Fechar Tradutor de Voz"
            className="p-2 rounded-lg text-stone-400 hover:text-white hover:bg-stone-800 transition cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Controls */}
        <div className="p-5 space-y-4 overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="live-translate-lang"
                className="block text-[11px] font-medium text-stone-300 mb-1.5"
              >
                Idioma de destino da fala
              </label>
              <select
                id="live-translate-lang"
                value={targetLang}
                disabled={sessionState !== 'idle'}
                onChange={(e) => setTargetLang(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-stone-950 border border-stone-700 text-stone-100 text-xs disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="live-translate-voice"
                className="block text-[11px] font-medium text-stone-300 mb-1.5"
              >
                Voz da tradução
              </label>
              <select
                id="live-translate-voice"
                value={selectedVoice}
                disabled={sessionState !== 'idle' || voicesLoading}
                onChange={(e) => setSelectedVoice(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-stone-950 border border-stone-700 text-stone-100 text-xs disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                <option value="">Espelhar voz do falante (Padrão)</option>
                {voices.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.displayName} {v.gender ? `(${v.gender})` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {voicesError && (
            <div className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-950/60 border border-amber-600/50 text-amber-200 text-[11px]">
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>{voicesError}</span>
            </div>
          )}

          {errorMsg && (
            <div className="flex items-start gap-2 p-3 rounded-lg bg-red-950/70 border border-red-600/60 text-red-200 text-xs">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Action Bar & Mic Level */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-stone-950/80 border border-stone-800">
            <div className="flex items-center gap-2.5">
              {sessionState === 'idle' ? (
                <button
                  type="button"
                  onClick={() => void startSession()}
                  className="px-4 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Mic className="w-4 h-4" />
                  <span>Iniciar Microfone</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopSession}
                  className="px-4 py-2.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold flex items-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  {sessionState === 'connecting' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <MicOff className="w-4 h-4" />
                  )}
                  <span>{sessionState === 'connecting' ? 'Conectando...' : 'Encerrar Sessão'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setOutputMuted((m) => !m)}
                title={outputMuted ? 'Ativar áudio da tradução' : 'Silenciar áudio da tradução'}
                className={`px-3 py-2.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
                  outputMuted
                    ? 'bg-stone-800 border-red-600/60 text-red-300'
                    : 'bg-stone-800/80 border-stone-700 text-stone-200 hover:bg-stone-700'
                }`}
              >
                {outputMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
                <span>{outputMuted ? 'Áudio Mudo' : 'Áudio Ativo'}</span>
              </button>
            </div>

            <div className="flex items-center gap-2 text-[11px] font-mono text-stone-300 tabular-nums">
              <Radio
                className={`w-4 h-4 ${
                  sessionState === 'live' ? 'text-emerald-400' : 'text-stone-500'
                }`}
              />
              <span>
                {sessionState === 'live'
                  ? 'AO VIVO'
                  : sessionState === 'connecting'
                  ? 'CONECTANDO'
                  : 'PRONTO'}
              </span>
              <div className="w-16 h-2 rounded bg-stone-800 overflow-hidden">
                <div
                  className="h-full bg-emerald-400 transition-[width] duration-75"
                  style={{ width: `${Math.round(micLevel * 100)}%` }}
                />
              </div>
            </div>
          </div>

          {/* Live Transcripts */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-stone-300">
                Transcrições em tempo real
              </span>
              {transcripts.length > 0 && (
                <button
                  type="button"
                  onClick={() => setTranscripts([])}
                  className="text-[11px] text-stone-400 hover:text-stone-200 flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Limpar</span>
                </button>
              )}
            </div>

            <div
              data-no-translate="true"
              className="h-48 overflow-y-auto rounded-xl bg-stone-950 border border-stone-800 p-3 space-y-2 text-xs"
            >
              {transcripts.length === 0 ? (
                <div className="h-full flex items-center justify-center text-stone-500 text-center px-4">
                  Clique em &quot;Iniciar Microfone&quot; e fale no seu idioma para ouvir e ler a tradução simultânea.
                </div>
              ) : (
                transcripts.map((entry) => (
                  <div
                    key={entry.id}
                    className={`px-3 py-2 rounded-lg border ${
                      entry.kind === 'input'
                        ? 'bg-stone-900 border-stone-700 text-stone-200'
                        : entry.kind === 'output'
                        ? 'bg-sky-950/60 border-sky-700/60 text-sky-100'
                        : 'bg-stone-900/50 border-stone-800 text-stone-400 text-[11px]'
                    }`}
                  >
                    {entry.kind !== 'system' && (
                      <div className="text-[10px] font-bold mb-0.5 text-stone-400">
                        {entry.kind === 'input' ? 'Você' : `Tradução (${getLanguageMeta(targetLang).nativeName})`}
                      </div>
                    )}
                    <p className="leading-relaxed">{entry.text}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-stone-800 bg-stone-950/70 flex justify-end">
          <button
            type="button"
            onClick={() => {
              stopSession();
              onClose();
            }}
            className="px-4 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs font-medium cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
