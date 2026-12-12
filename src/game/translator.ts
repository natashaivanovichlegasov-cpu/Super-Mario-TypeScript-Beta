/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { canPersistOptionalLocalData } from './legalCompliance.ts';

export interface SupportedLanguage {
  code: string;
  label: string;
  nativeName: string;
  isRtl?: boolean;
}

export const DEFAULT_SOURCE_LANGUAGE = 'pt-BR';
export const UI_LANGUAGE_STORAGE_KEY = 'smb_ui_language';
const CACHE_STORAGE_PREFIX = 'smb_ui_tr_cache_v1_';
const MAX_LOCAL_CACHE_ENTRIES = 1200;

export const SUPPORTED_LANGUAGES: readonly SupportedLanguage[] = [
  // Américas & Lusofonia
  { code: 'pt-BR', label: 'Português (Brasil)', nativeName: 'Português (BR)' },
  { code: 'pt-PT', label: 'Português (Portugal)', nativeName: 'Português (PT)' },
  { code: 'en', label: 'English (US)', nativeName: 'English' },
  { code: 'en-GB', label: 'English (UK)', nativeName: 'English (UK)' },
  { code: 'es', label: 'Español (España / Global)', nativeName: 'Español' },
  { code: 'es-419', label: 'Español (Latinoamérica)', nativeName: 'Español (LatAm)' },
  { code: 'fr', label: 'Français (France)', nativeName: 'Français' },
  { code: 'fr-CA', label: 'Français (Canada)', nativeName: 'Français (CA)' },
  { code: 'ht', label: 'Kreyòl Ayisyen (Haitiano)', nativeName: 'Kreyòl Ayisyen' },
  { code: 'gn', label: 'Avañeʼẽ (Guarani)', nativeName: 'Avañeʼẽ' },
  { code: 'qu', label: 'Runa Simi (Quíchua)', nativeName: 'Runa Simi' },

  // Europa Ocidental, Nórdica & Céltica
  { code: 'de', label: 'Deutsch (Alemão)', nativeName: 'Deutsch' },
  { code: 'it', label: 'Italiano', nativeName: 'Italiano' },
  { code: 'nl', label: 'Nederlands (Holandês)', nativeName: 'Nederlands' },
  { code: 'sv', label: 'Svenska (Sueco)', nativeName: 'Svenska' },
  { code: 'no', label: 'Norsk (Norueguês)', nativeName: 'Norsk' },
  { code: 'da', label: 'Dansk (Dinamarquês)', nativeName: 'Dansk' },
  { code: 'fi', label: 'Suomi (Finlandês)', nativeName: 'Suomi' },
  { code: 'is', label: 'Íslenska (Islandês)', nativeName: 'Íslenska' },
  { code: 'ca', label: 'Català (Catalão)', nativeName: 'Català' },
  { code: 'gl', label: 'Galego', nativeName: 'Galego' },
  { code: 'eu', label: 'Euskara (Basco)', nativeName: 'Euskara' },
  { code: 'ga', label: 'Gaeilge (Irlandês)', nativeName: 'Gaeilge' },
  { code: 'cy', label: 'Cymraeg (Galês)', nativeName: 'Cymraeg' },
  { code: 'mt', label: 'Malti (Maltês)', nativeName: 'Malti' },
  { code: 'lb', label: 'Lëtzebuergesch (Luxemburguês)', nativeName: 'Lëtzebuergesch' },

  // Europa Central, Oriental & Bálcãs
  { code: 'pl', label: 'Polski (Polonês)', nativeName: 'Polski' },
  { code: 'ru', label: 'Русский (Russo)', nativeName: 'Русский' },
  { code: 'uk', label: 'Українська (Ucraniano)', nativeName: 'Українська' },
  { code: 'be', label: 'Беларуская (Bielorrusso)', nativeName: 'Беларуская' },
  { code: 'cs', label: 'Čeština (Tcheco)', nativeName: 'Čeština' },
  { code: 'sk', label: 'Slovenčina (Eslovaco)', nativeName: 'Slovenčina' },
  { code: 'hu', label: 'Magyar (Húngaro)', nativeName: 'Magyar' },
  { code: 'ro', label: 'Română (Romeno)', nativeName: 'Română' },
  { code: 'bg', label: 'Български (Búlgaro)', nativeName: 'Български' },
  { code: 'el', label: 'Ελληνικά (Grego)', nativeName: 'Ελληνικά' },
  { code: 'sr', label: 'Српски (Sérvio)', nativeName: 'Српски' },
  { code: 'hr', label: 'Hrvatski (Croata)', nativeName: 'Hrvatski' },
  { code: 'bs', label: 'Bosanski (Bósnio)', nativeName: 'Bosanski' },
  { code: 'sl', label: 'Slovenščina (Esloveno)', nativeName: 'Slovenščina' },
  { code: 'mk', label: 'Македонски (Macedônio)', nativeName: 'Македонски' },
  { code: 'sq', label: 'Shqip (Albanês)', nativeName: 'Shqip' },
  { code: 'et', label: 'Eesti (Estoniano)', nativeName: 'Eesti' },
  { code: 'lv', label: 'Latviešu (Letão)', nativeName: 'Latviešu' },
  { code: 'lt', label: 'Lietuvių (Lituano)', nativeName: 'Lietuvių' },

  // Oriente Médio & Norte da África (incl. RTL)
  { code: 'ar', label: 'العربية (Árabe)', nativeName: 'العربية', isRtl: true },
  { code: 'he', label: 'עברית (Hebraico)', nativeName: 'עברית', isRtl: true },
  { code: 'fa', label: 'فارسی (Persa / Farsi)', nativeName: 'فارسی', isRtl: true },
  { code: 'tr', label: 'Türkçe (Turco)', nativeName: 'Türkçe' },
  { code: 'ku', label: 'Kurdî (Curdo)', nativeName: 'Kurdî' },
  { code: 'ps', label: 'پښتو (Pashto)', nativeName: 'پښتو', isRtl: true },

  // Ásia Oriental & Sudeste Asiático
  { code: 'ja', label: '日本語 (Japonês)', nativeName: '日本語' },
  { code: 'ko', label: '한국어 (Coreano)', nativeName: '한국어' },
  { code: 'zh-CN', label: '中文 简体 (Chinês Simplificado)', nativeName: '中文 (简体)' },
  { code: 'zh-TW', label: '中文 繁體 (Chinês Tradicional)', nativeName: '中文 (繁體)' },
  { code: 'vi', label: 'Tiếng Việt (Vietnamita)', nativeName: 'Tiếng Việt' },
  { code: 'th', label: 'ไทย (Tailandês)', nativeName: 'ไทย' },
  { code: 'id', label: 'Bahasa Indonesia (Indonésio)', nativeName: 'Bahasa Indonesia' },
  { code: 'ms', label: 'Bahasa Melayu (Malaio)', nativeName: 'Bahasa Melayu' },
  { code: 'tl', label: 'Tagalog / Filipino', nativeName: 'Tagalog' },
  { code: 'km', label: 'ភាសាខ្មែរ (Khmer)', nativeName: 'ភាសាខ្មែរ' },
  { code: 'lo', label: 'ລາວ (Laosiano)', nativeName: 'ລາວ' },
  { code: 'my', label: 'မြန်မာ (Birmanês)', nativeName: 'မြန်မာ' },
  { code: 'mn', label: 'Монгол (Mongol)', nativeName: 'Монгол' },

  // Sul da Ásia, Cáucaso & Ásia Central
  { code: 'hi', label: 'हिन्दी (Hindi)', nativeName: 'हिन्दी' },
  { code: 'bn', label: 'বাংলা (Bengali)', nativeName: 'বাংলা' },
  { code: 'ur', label: 'اردو (Urdu)', nativeName: 'اردو', isRtl: true },
  { code: 'pa', label: 'ਪੰਜਾਬੀ (Punjabi)', nativeName: 'ਪੰਜਾਬੀ' },
  { code: 'ta', label: 'தமிழ் (Tâmil)', nativeName: 'தமிழ்' },
  { code: 'te', label: 'తెలుగు (Telugu)', nativeName: 'తెలుగు' },
  { code: 'mr', label: 'मराठी (Marathi)', nativeName: 'मराठी' },
  { code: 'gu', label: 'ગુજરાતી (Gujarati)', nativeName: 'ગુજરાતી' },
  { code: 'kn', label: 'ಕನ್ನಡ (Canará)', nativeName: 'ಕನ್ನಡ' },
  { code: 'ml', label: 'മലയാളം (Malaiala)', nativeName: 'മലയാളം' },
  { code: 'ne', label: 'नेपाली (Nepalês)', nativeName: 'नेपाली' },
  { code: 'si', label: 'සිංහල (Cingalês)', nativeName: 'සිංහල' },
  { code: 'ka', label: 'ქართული (Georgiano)', nativeName: 'ქართული' },
  { code: 'hy', label: 'Հայերեն (Armênio)', nativeName: 'Հայերեն' },
  { code: 'az', label: 'Azərbaycanca (Azerbaijano)', nativeName: 'Azərbaycanca' },
  { code: 'kk', label: 'Қазақша (Cazaque)', nativeName: 'Қазақша' },
  { code: 'uz', label: 'Oʻzbekcha (Uzbeque)', nativeName: 'Oʻzbekcha' },

  // África
  { code: 'sw', label: 'Kiswahili (Suaíli)', nativeName: 'Kiswahili' },
  { code: 'am', label: 'አማርኛ (Amárico)', nativeName: 'አማርኛ' },
  { code: 'ha', label: 'Hausa (Hauçá)', nativeName: 'Hausa' },
  { code: 'yo', label: 'Yorùbá (Iorubá)', nativeName: 'Yorùbá' },
  { code: 'ig', label: 'Igbo', nativeName: 'Igbo' },
  { code: 'zu', label: 'isiZulu (Zulu)', nativeName: 'isiZulu' },
  { code: 'xh', label: 'isiXhosa (Xhosa)', nativeName: 'isiXhosa' },
  { code: 'af', label: 'Afrikaans (Africâner)', nativeName: 'Afrikaans' },
  { code: 'so', label: 'Soomaali (Somali)', nativeName: 'Soomaali' },
  { code: 'mg', label: 'Malagasy (Malgaxe)', nativeName: 'Malagasy' },

  // Oceania & Clássicos / Auxiliares
  { code: 'mi', label: 'Te Reo Māori (Maori)', nativeName: 'Māori' },
  { code: 'haw', label: 'ʻŌlelo Hawaiʻi (Havaiano)', nativeName: 'ʻŌlelo Hawaiʻi' },
  { code: 'sm', label: 'Gagana Sāmoa (Samoano)', nativeName: 'Sāmoa' },
  { code: 'eo', label: 'Esperanto', nativeName: 'Esperanto' },
  { code: 'la', label: 'Latina (Latim)', nativeName: 'Latina' },
] as const;

const RTL_LANG_PREFIXES = new Set(['ar', 'he', 'fa', 'ur', 'ps', 'sd', 'ug', 'yi', 'dv']);

export function isRtlLanguage(code: string): boolean {
  const clean = code.trim().toLowerCase();
  const matched = SUPPORTED_LANGUAGES.find(l => l.code.toLowerCase() === clean);
  if (matched?.isRtl !== undefined) return matched.isRtl;
  const base = clean.split(/[-_]/)[0];
  return RTL_LANG_PREFIXES.has(base);
}

export function getLanguageMeta(code: string): SupportedLanguage {
  const clean = code.trim();
  const exact = SUPPORTED_LANGUAGES.find(l => l.code.toLowerCase() === clean.toLowerCase());
  if (exact) return exact;

  const base = clean.split(/[-_]/)[0]?.toLowerCase();
  if (base) {
    const baseMatch = SUPPORTED_LANGUAGES.find(l => l.code.toLowerCase() === base);
    if (baseMatch && clean.toLowerCase() === base) {
      return baseMatch;
    }
  }

  try {
    if (typeof Intl !== 'undefined' && typeof (Intl as any).DisplayNames === 'function') {
      const dn = new (Intl as any).DisplayNames([clean, 'en'], { type: 'language' });
      const localized = dn.of(clean);
      if (localized && typeof localized === 'string' && localized !== clean) {
        return {
          code: clean,
          label: `${localized} (${clean})`,
          nativeName: localized,
          isRtl: isRtlLanguage(clean),
        };
      }
    }
  } catch {
    // fallback for custom free-form language names/codes
  }

  return {
    code: clean,
    label: clean,
    nativeName: clean,
    isRtl: isRtlLanguage(clean),
  };
}

export function detectBrowserLanguage(): string {
  if (typeof navigator === 'undefined') return DEFAULT_SOURCE_LANGUAGE;
  const candidates = [
    ...(Array.isArray(navigator.languages) ? navigator.languages : []),
    navigator.language,
  ].filter((c): c is string => typeof c === 'string' && c.trim().length > 0);

  for (const raw of candidates) {
    const clean = raw.trim();
    const exact = SUPPORTED_LANGUAGES.find(l => l.code.toLowerCase() === clean.toLowerCase());
    if (exact) return exact.code;
    const base = clean.split(/[-_]/)[0]?.toLowerCase();
    if (base) {
      const byBase = SUPPORTED_LANGUAGES.find(
        l => l.code.toLowerCase() === base || l.code.toLowerCase().startsWith(`${base}-`)
      );
      if (byBase) return byBase.code;
    }
  }
  return candidates[0]?.trim() || DEFAULT_SOURCE_LANGUAGE;
}

export function loadSavedUiLanguage(): string {
  try {
    const saved = localStorage.getItem(UI_LANGUAGE_STORAGE_KEY);
    if (saved && saved.trim()) return saved.trim();
  } catch {
    // ignore storage restriction
  }
  return DEFAULT_SOURCE_LANGUAGE;
}

export function saveUiLanguage(code: string): void {
  try {
    if (canPersistOptionalLocalData()) {
      localStorage.setItem(UI_LANGUAGE_STORAGE_KEY, code);
    }
  } catch {
    // ignore storage restriction
  }
}

const memoryCaches = new Map<string, Map<string, string>>();

export function getLanguageCache(langCode: string): Map<string, string> {
  let cache = memoryCaches.get(langCode);
  if (cache) return cache;
  cache = new Map<string, string>();
  try {
    const raw = localStorage.getItem(`${CACHE_STORAGE_PREFIX}${langCode}`);
    if (raw) {
      const parsed = JSON.parse(raw) as Array<[string, string]>;
      if (Array.isArray(parsed)) {
        for (const entry of parsed) {
          if (
            Array.isArray(entry) &&
            typeof entry[0] === 'string' &&
            typeof entry[1] === 'string'
          ) {
            cache.set(entry[0], entry[1]);
          }
        }
      }
    }
  } catch {
    // ignore malformed cache
  }
  memoryCaches.set(langCode, cache);
  return cache;
}

export function persistLanguageCache(langCode: string): void {
  if (!canPersistOptionalLocalData()) return;
  const cache = memoryCaches.get(langCode);
  if (!cache || cache.size === 0) return;
  try {
    const entries = Array.from(cache.entries()).slice(-MAX_LOCAL_CACHE_ENTRIES);
    localStorage.setItem(`${CACHE_STORAGE_PREFIX}${langCode}`, JSON.stringify(entries));
  } catch {
    // ignore quota errors
  }
}

// --- IN-GAME CANVAS SYNCHRONOUS TRANSLATION BRIDGE ---

export const CORE_GAME_CANVAS_STRINGS: readonly string[] = [
  'WORLD',
  'TIME',
  'COORD DEBUG',
  'LOVE POINTS',
  'DEBUG USE',
  'CHEAT USE',
  'CONDICAO',
  'BONUS STAGE · VIDAS & POWER-UPS',
  'BONUS CONCLUIDO!',
  'VIDAS',
  'RESTAM',
  'VIDAS GANHAS',
  'CAIXA MENSAGEM',
  'CAIXA DE MENSAGENS SMW! EDITE ESTA MENSAGEM NO EDITOR DE FASES.',
  '[PULO / ENTER] CONTINUAR',
  'ILLEGAL INSTRUCTION',
  'SYSTEM HALTED - SCREEN CORRUPTED',
  'PRESSIONE BOTÃO DO DESENVOLVEDOR',
  'OBRIGADO',
  'CASTELO DE JOHANNNNES89',
  'MAS A NOSSA PRINCESA',
  'ESTÁ EM OUTRO CASTELO!',
  'LIVRE DE',
  'VOCÊ VENCEU OS 7 MUNDOS!',
  'BEM-VINDO AO CASTELO FINAL!',
  'ELENCO DE MONSTROS',
  'Fim',
  'MODO ESCURO (LANTERNA)',
  'SAÍDA TELA',
];

let activeUiLanguageCode = DEFAULT_SOURCE_LANGUAGE;
const pendingCanvasTexts = new Map<string, Set<string>>();
const queuedAlreadyInLanguage = new Map<string, Set<string>>();
const canvasQueueListeners = new Set<() => void>();

export function getActiveUiLanguage(): string {
  return activeUiLanguageCode;
}

export function setActiveUiLanguage(code: string): void {
  activeUiLanguageCode = code.trim() || DEFAULT_SOURCE_LANGUAGE;
}

export function registerCanvasTextQueueListener(listener: () => void): () => void {
  canvasQueueListeners.add(listener);
  return () => {
    canvasQueueListeners.delete(listener);
  };
}

export function drainPendingCanvasTexts(langCode: string): string[] {
  const set = pendingCanvasTexts.get(langCode);
  if (!set || set.size === 0) return [];
  const items = Array.from(set);
  set.clear();
  return items;
}

export function queueCanvasTranslation(rawText: string, langCode = activeUiLanguageCode): void {
  if (!langCode || langCode === DEFAULT_SOURCE_LANGUAGE) return;
  const trimmed = rawText.trim();
  if (!trimmed || shouldSkipTranslatableText(trimmed)) return;
  const cache = getLanguageCache(langCode);
  if (cache.has(trimmed)) return;

  let seen = queuedAlreadyInLanguage.get(langCode);
  if (!seen) {
    seen = new Set<string>();
    queuedAlreadyInLanguage.set(langCode, seen);
  }
  if (seen.has(trimmed)) return;
  seen.add(trimmed);

  let queue = pendingCanvasTexts.get(langCode);
  if (!queue) {
    queue = new Set<string>();
    pendingCanvasTexts.set(langCode, queue);
  }
  queue.add(trimmed);

  canvasQueueListeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // ignore listener error
    }
  });
}

export function clearCanvasTranslationAttempt(langCode: string): void {
  queuedAlreadyInLanguage.delete(langCode);
  pendingCanvasTexts.delete(langCode);
}

/**
 * Synchronous, 60fps-safe lookup for Canvas-rendered strings.
 * Returns translated text immediately when cached, or queues background translation.
 */
export function tGame(rawText: string): string {
  const lang = activeUiLanguageCode;
  if (!rawText || lang === DEFAULT_SOURCE_LANGUAGE) return rawText;
  const trimmed = rawText.trim();
  if (!trimmed || shouldSkipTranslatableText(trimmed)) return rawText;

  const cache = getLanguageCache(lang);
  const translated = cache.get(trimmed);
  if (translated !== undefined) {
    const lead = rawText.match(/^\s*/)?.[0] ?? '';
    const trail = rawText.match(/\s*$/)?.[0] ?? '';
    return `${lead}${translated}${trail}`;
  }

  queueCanvasTranslation(trimmed, lang);
  return rawText;
}

// --- DOM FILTERING & BATCH API CLIENT ---

const IGNORED_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'SVG',
  'CANVAS',
  'CODE',
  'PRE',
  'KBD',
  'TEXTAREA',
  'INPUT',
]);

export function shouldSkipTranslatableText(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1000) return true;
  // Pure digits, clock times (e.g. 12:34), counters (x03, 1-1, 000400), symbols, URLs, hex/IDs
  if (/^[\d\s.,:;+\-*/%$!?=()[\]{}|#@~^&<>xX×•·✓—–_\\/]+$/.test(trimmed)) return true;
  if (/^0x[0-9a-f]+$/i.test(trimmed)) return true;
  if (/^SMT\.[A-Z0-9.]+$/i.test(trimmed)) return true;
  if (/^https?:\/\//i.test(trimmed)) return true;
  if (/^[A-Z0-9_-]{1,8}$/.test(trimmed) && /\d/.test(trimmed)) return true;
  // Must contain at least one letter across Latin, Cyrillic, CJK, Kana, Hangul, Arabic, Devanagari, Thai
  if (!/[\p{L}]/u.test(trimmed)) return true;
  return false;
}

export function isElementTranslationBlocked(el: Element | null): boolean {
  let curr: Element | null = el;
  while (curr) {
    if (IGNORED_TAGS.has(curr.tagName)) return true;
    if (curr.hasAttribute('data-no-translate') || curr.getAttribute('translate') === 'no') {
      return true;
    }
    curr = curr.parentElement;
  }
  return false;
}

export interface TranslateBatchResponse {
  targetLanguageCode: string;
  translations: Array<{ id: string; translated: string }>;
}

export async function requestTranslateBatch(
  targetLanguageCode: string,
  targetLanguageName: string,
  items: Array<{ id: string; text: string }>,
  signal?: AbortSignal
): Promise<TranslateBatchResponse> {
  const response = await fetch('/api/translate-batch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      targetLanguageCode,
      targetLanguageName,
      items,
    }),
    signal,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.error || `Translation error (${response.status})`);
  }
  return {
    targetLanguageCode: data?.targetLanguageCode || targetLanguageCode,
    translations: Array.isArray(data?.translations) ? data.translations : [],
  };
}
