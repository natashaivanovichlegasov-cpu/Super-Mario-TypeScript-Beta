import { GoogleGenAI, LiveServerMessage, Modality, ThinkingLevel, Type } from '@google/genai';
import type { Request, Response } from 'express';
import { WebSocketServer, WebSocket } from 'ws';

// Dedicated shared Gemini client for fast text/UI batch translation (gemini-4-hydrogen)
export const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Dedicated v1beta Gemini client for Live API (BidiGenerateContent) & Voices
export const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const TRANSLATION_CACHE_MAX = 8000;
const serverTranslationCache = new Map<string, string>();

function setCachedTranslation(cacheKey: string, value: string): void {
  if (serverTranslationCache.size >= TRANSLATION_CACHE_MAX) {
    const firstKey = serverTranslationCache.keys().next().value;
    if (firstKey !== undefined) {
      serverTranslationCache.delete(firstKey);
    }
  }
  serverTranslationCache.set(cacheKey, value);
}

function sanitizeLangCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
  return cleaned;
}

function sanitizeLangName(raw: unknown, fallbackCode: string): string {
  if (typeof raw !== 'string') return fallbackCode;
  const cleaned = raw.replace(/[\u0000-\u001F\u007F<>]/g, '').trim().slice(0, 64);
  return cleaned || fallbackCode;
}

function formatGeminiErrorStatus(err: unknown): { status: number; message: string; code: string } {
  const anyErr = err as any;
  const rawMsg = String(anyErr?.message || err || 'Gemini API error');
  const numericStatus = Number(anyErr?.status || anyErr?.code);
  if (!process.env.GEMINI_API_KEY) {
    return {
      status: 500,
      code: 'MISSING_API_KEY',
      message: 'GEMINI_API_KEY is not configured on the server (Settings > Secrets).',
    };
  }
  if (numericStatus === 403 || rawMsg.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      code: 'PERMISSION_DENIED',
      message: 'Gemini API permission denied. Check your API key in Settings > Secrets.',
    };
  }
  if (numericStatus === 400 || rawMsg.includes('API_KEY_INVALID') || rawMsg.includes('INVALID_ARGUMENT')) {
    return {
      status: 400,
      code: 'INVALID_ARGUMENT',
      message: rawMsg,
    };
  }
  if (numericStatus === 429 || rawMsg.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      code: 'RESOURCE_EXHAUSTED',
      message: 'Gemini API rate limit or quota reached. Please try again in a moment.',
    };
  }
  if (numericStatus === 404 || rawMsg.includes('NOT_FOUND')) {
    return {
      status: 404,
      code: 'NOT_FOUND',
      message: rawMsg,
    };
  }
  return {
    status: numericStatus >= 400 && numericStatus < 600 ? numericStatus : 502,
    code: 'UPSTREAM_ERROR',
    message: rawMsg,
  };
}

export async function handleTranslateBatchRoute(req: Request, res: Response): Promise<void> {
  const targetLanguageCode = sanitizeLangCode(req.body?.targetLanguageCode);
  const targetLanguageName = sanitizeLangName(req.body?.targetLanguageName, targetLanguageCode);
  const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];

  if (!targetLanguageCode) {
    res.status(400).json({ error: 'targetLanguageCode is required.', code: 'BAD_REQUEST' });
    return;
  }

  const sanitizedItems: Array<{ id: string; text: string }> = [];
  for (const item of rawItems.slice(0, 80)) {
    if (!item || typeof item !== 'object') continue;
    const id = typeof item.id === 'string' ? item.id.slice(0, 64) : '';
    const text = typeof item.text === 'string' ? item.text.slice(0, 1200) : '';
    if (!id || !text.trim()) continue;
    sanitizedItems.push({ id, text });
  }

  if (sanitizedItems.length === 0) {
    res.json({ targetLanguageCode, translations: [] });
    return;
  }

  const resultMap = new Map<string, string>();
  const uncachedItems: Array<{ id: string; text: string }> = [];

  for (const item of sanitizedItems) {
    const cacheKey = `${targetLanguageCode}:::${item.text}`;
    const cached = serverTranslationCache.get(cacheKey);
    if (cached !== undefined) {
      resultMap.set(item.id, cached);
    } else {
      uncachedItems.push(item);
    }
  }

  if (uncachedItems.length > 0) {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({
        error: 'GEMINI_API_KEY is not configured on the server (Settings > Secrets).',
        code: 'MISSING_API_KEY',
      });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: JSON.stringify({
          targetLanguageCode,
          targetLanguageName,
          items: uncachedItems,
        }),
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            `You are a universal video game localization engine for a retro Mario-style platformer & level editor. ` +
            `Translate every entry in items[].text naturally and concisely into ${targetLanguageName} (BCP-47: ${targetLanguageCode}). ` +
            `Preserve emojis, numbers, shortcuts like [Space], [Enter], [P], HTML entities/tokens, brand names (Super Mario, Yoshi, WazzimaGiygg, Nintendo, SNES, MIDI, JSON, Firebase, LGPD, SMT.* IDs), and formatting. ` +
            `Keep labels concise so they fit UI buttons and HUD cleanly. Return JSON matching the schema with matching ids.`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              translations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    translated: { type: Type.STRING },
                  },
                  required: ['id', 'translated'],
                },
              },
            },
            required: ['translations'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{"translations":[]}').trim());
      const translatedList: Array<{ id: string; translated: string }> = Array.isArray(parsed?.translations)
        ? parsed.translations
        : [];
      const textById = new Map(uncachedItems.map(i => [i.id, i.text]));

      for (const entry of translatedList) {
        if (!entry || typeof entry.id !== 'string' || typeof entry.translated !== 'string') continue;
        const originalText = textById.get(entry.id);
        if (!originalText) continue;
        const cleanTranslated = entry.translated.trim() || originalText;
        resultMap.set(entry.id, cleanTranslated);
        setCachedTranslation(`${targetLanguageCode}:::${originalText}`, cleanTranslated);
      }
    } catch (err) {
      const formatted = formatGeminiErrorStatus(err);
      res.status(formatted.status).json({
        error: formatted.message,
        code: formatted.code,
      });
      return;
    }
  }

  const translations = sanitizedItems.map(item => ({
    id: item.id,
    translated: resultMap.get(item.id) ?? item.text,
  }));

  res.json({ targetLanguageCode, translations });
}

export async function handleLiveTranslateVoicesRoute(_req: Request, res: Response): Promise<void> {
  if (!process.env.GEMINI_API_KEY) {
    res.status(500).json({
      error: 'GEMINI_API_KEY is not configured on the server (Settings > Secrets).',
      code: 'MISSING_API_KEY',
    });
    return;
  }
  try {
    const { voices = [] } = await liveAi.voices.list({
      type: ['prebuilt'],
      page_size: 40,
    });
    res.json({
      voices: voices.map((v: any) => ({
        id: v.id,
        displayName: v.display_name || v.id,
        gender: v.gender || '',
        languageCode: v.language_code || '',
        description: v.description || '',
      })),
    });
  } catch (err) {
    const formatted = formatGeminiErrorStatus(err);
    res.status(formatted.status).json({
      error: formatted.message,
      code: formatted.code,
    });
  }
}

export function createLiveTranslateWebSocketServer(): WebSocketServer {
  const liveWss = new WebSocketServer({ noServer: true });

  liveWss.on('connection', (clientWs: WebSocket, req) => {
    const url = new URL(req.url || '/ws/live-translate', 'http://localhost');
    const initialTargetLang = sanitizeLangCode(url.searchParams.get('targetLanguageCode')) || 'en';
    const initialVoice = sanitizeLangName(url.searchParams.get('voiceName'), '').replace(/[^a-zA-Z0-9_-]/g, '');

    let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let sessionConnecting = false;
    let closedByClient = false;
    const pendingAudioChunks: string[] = [];

    const closeSession = () => {
      closedByClient = true;
      pendingAudioChunks.length = 0;
      if (session) {
        try {
          session.close();
        } catch {
          // ignore
        }
        session = null;
      }
    };

    const connectLiveSession = async (targetLanguageCode: string, voiceName?: string) => {
      if (sessionConnecting || session || closedByClient) return;
      if (!process.env.GEMINI_API_KEY) {
        if (clientWs.readyState === WebSocket.OPEN) {
          clientWs.send(
            JSON.stringify({
              type: 'error',
              code: 'MISSING_API_KEY',
              error: 'GEMINI_API_KEY is not configured on the server (Settings > Secrets).',
            })
          );
        }
        return;
      }

      sessionConnecting = true;
      try {
        const cleanVoice = voiceName && !voiceName.startsWith('voice_') && !voiceName.startsWith('voicekey_')
          ? voiceName
          : '';

        const connectedSession = await liveAi.live.connect({
          model: 'gemini-4-live-translate',
          config: {
            responseModalities: [Modality.AUDIO],
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            translationConfig: {
              targetLanguageCode,
              echoTargetLanguage: false,
            },
            ...(cleanVoice
              ? {
                  speechConfig: {
                    voiceConfig: {
                      prebuiltVoiceConfig: { voiceName: cleanVoice },
                    },
                  },
                }
              : {}),
          },
          callbacks: {
            onmessage: (message: LiveServerMessage) => {
              if (clientWs.readyState !== WebSocket.OPEN) return;
              const content = message.serverContent;
              if (content?.inputTranscription?.text) {
                clientWs.send(
                  JSON.stringify({
                    type: 'input_transcript',
                    inputTranscript: content.inputTranscription.text,
                  })
                );
              }
              if (content?.outputTranscription?.text) {
                clientWs.send(
                  JSON.stringify({
                    type: 'output_transcript',
                    outputTranscript: content.outputTranscription.text,
                  })
                );
              }
              if (content?.interrupted) {
                clientWs.send(JSON.stringify({ type: 'interrupted', interrupted: true }));
              }
              if (content?.turnComplete) {
                clientWs.send(JSON.stringify({ type: 'turn_complete' }));
              }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  clientWs.send(
                    JSON.stringify({
                      type: 'audio',
                      audio: part.inlineData.data,
                    })
                  );
                }
              }
            },
            onerror: (err: any) => {
              if (clientWs.readyState === WebSocket.OPEN) {
                const formatted = formatGeminiErrorStatus(err);
                clientWs.send(
                  JSON.stringify({
                    type: 'error',
                    code: formatted.code,
                    error: formatted.message,
                  })
                );
              }
            },
            onclose: (ev: any) => {
              if (clientWs.readyState === WebSocket.OPEN) {
                clientWs.send(
                  JSON.stringify({
                    type: 'closed',
                    code: ev?.code,
                    reason: ev?.reason,
                  })
                );
              }
            },
          },
        });

        if (closedByClient) {
          try {
            connectedSession.close();
          } catch {
            // ignore
          }
          return;
        }

        session = connectedSession;
        sessionConnecting = false;

        if (clientWs.readyState === WebSocket.OPEN) {
          clientWs.send(
            JSON.stringify({
              type: 'ready',
              targetLanguageCode,
            })
          );
        }

        while (pendingAudioChunks.length > 0 && session) {
          const chunk = pendingAudioChunks.shift()!;
          session.sendRealtimeInput({
            audio: { data: chunk, mimeType: 'audio/pcm;rate=16000' },
          });
        }
      } catch (err) {
        sessionConnecting = false;
        const formatted = formatGeminiErrorStatus(err);
        if (clientWs.readyState === WebSocket.OPEN) {
          clientWs.send(
            JSON.stringify({
              type: 'error',
              code: formatted.code,
              error: formatted.message,
            })
          );
        }
      }
    };

    if (url.searchParams.has('targetLanguageCode')) {
      void connectLiveSession(initialTargetLang, initialVoice);
    }

    clientWs.on('message', (rawData) => {
      try {
        const msg = JSON.parse(rawData.toString());
        if (!msg || typeof msg !== 'object') return;

        if (msg.type === 'start') {
          const targetLang = sanitizeLangCode(msg.targetLanguageCode) || initialTargetLang;
          const voice = typeof msg.voiceName === 'string'
            ? msg.voiceName.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)
            : initialVoice;
          void connectLiveSession(targetLang, voice);
          return;
        }

        if (msg.type === 'stop') {
          closeSession();
          return;
        }

        if (typeof msg.audio === 'string' && msg.audio.length > 0) {
          if (session) {
            session.sendRealtimeInput({
              audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
            });
          } else {
            if (pendingAudioChunks.length < 30) {
              pendingAudioChunks.push(msg.audio);
            }
          }
        }
      } catch (err) {
        const formatted = formatGeminiErrorStatus(err);
        if (clientWs.readyState === WebSocket.OPEN) {
          clientWs.send(
            JSON.stringify({
              type: 'error',
              code: formatted.code,
              error: formatted.message,
            })
          );
        }
      }
    });

    clientWs.on('close', closeSession);
    clientWs.on('error', closeSession);
  });

  return liveWss;
}
