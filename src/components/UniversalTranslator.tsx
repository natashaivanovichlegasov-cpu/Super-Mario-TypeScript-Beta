/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  CORE_GAME_CANVAS_STRINGS,
  DEFAULT_SOURCE_LANGUAGE,
  SUPPORTED_LANGUAGES,
  SupportedLanguage,
  clearCanvasTranslationAttempt,
  detectBrowserLanguage,
  drainPendingCanvasTexts,
  getLanguageCache,
  getLanguageMeta,
  isElementTranslationBlocked,
  isRtlLanguage,
  loadSavedUiLanguage,
  persistLanguageCache,
  registerCanvasTextQueueListener,
  requestTranslateBatch,
  saveUiLanguage,
  setActiveUiLanguage,
  shouldSkipTranslatableText,
} from '../game/translator.ts';

export interface TranslationContextValue {
  languageCode: string;
  languageMeta: SupportedLanguage;
  supportedLanguages: readonly SupportedLanguage[];
  setLanguageCode: (code: string) => void;
  detectAndSetBrowserLanguage: () => string;
  isTranslating: boolean;
  translationError: string | null;
  clearTranslationError: () => void;
}

const TranslationContext = createContext<TranslationContextValue>({
  languageCode: DEFAULT_SOURCE_LANGUAGE,
  languageMeta: getLanguageMeta(DEFAULT_SOURCE_LANGUAGE),
  supportedLanguages: SUPPORTED_LANGUAGES,
  setLanguageCode: () => {},
  detectAndSetBrowserLanguage: () => DEFAULT_SOURCE_LANGUAGE,
  isTranslating: false,
  translationError: null,
  clearTranslationError: () => {},
});

export function useUiTranslation(): TranslationContextValue {
  return useContext(TranslationContext);
}

const TRANSLATABLE_ATTRS = ['title', 'placeholder', 'aria-label', 'alt'] as const;

export const UniversalTranslatorProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [languageCode, setLanguageCodeState] = useState<string>(() => {
    const initial = loadSavedUiLanguage();
    setActiveUiLanguage(initial);
    return initial;
  });
  const [isTranslating, setIsTranslating] = useState<boolean>(false);
  const [translationError, setTranslationError] = useState<string | null>(null);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const languageRef = useRef<string>(languageCode);
  const applyingDomRef = useRef<boolean>(false);
  const originalDocTitleRef = useRef<string | null>(null);

  const originalTextMapRef = useRef(new WeakMap<Text, string>());
  const lastAppliedTextMapRef = useRef(new WeakMap<Text, string>());
  const originalAttrMapRef = useRef(new WeakMap<Element, Record<string, string>>());
  const lastAppliedAttrMapRef = useRef(new WeakMap<Element, Record<string, string>>());

  const activeAbortRef = useRef<AbortController | null>(null);
  const scanTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const failedTextsRef = useRef<Map<string, Set<string>>>(new Map());
  const preseededLangsRef = useRef<Set<string>>(new Set());

  const setLanguageCode = useCallback((nextCode: string) => {
    const clean = nextCode.trim() || DEFAULT_SOURCE_LANGUAGE;
    setActiveUiLanguage(clean);
    saveUiLanguage(clean);
    setTranslationError(null);
    setLanguageCodeState(clean);
  }, []);

  const detectAndSetBrowserLanguage = useCallback(() => {
    const detected = detectBrowserLanguage();
    setLanguageCode(detected);
    return detected;
  }, [setLanguageCode]);

  const clearTranslationError = useCallback(() => {
    setTranslationError(null);
  }, []);

  useEffect(() => {
    languageRef.current = languageCode;
    setActiveUiLanguage(languageCode);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = languageCode;
      document.documentElement.dir = isRtlLanguage(languageCode) ? 'rtl' : 'ltr';
      if (originalDocTitleRef.current === null) {
        originalDocTitleRef.current = document.title;
      }
      if (languageCode === DEFAULT_SOURCE_LANGUAGE && originalDocTitleRef.current) {
        document.title = originalDocTitleRef.current;
      }
    }
  }, [languageCode]);

  const applyAndTranslateRoot = useCallback(async () => {
    const root = rootRef.current;
    if (!root) return;

    const targetLang = languageRef.current;
    const isSourceLang = targetLang === DEFAULT_SOURCE_LANGUAGE;
    const cache = isSourceLang ? null : getLanguageCache(targetLang);
    const failedSet =
      failedTextsRef.current.get(targetLang) ??
      (() => {
        const s = new Set<string>();
        failedTextsRef.current.set(targetLang, s);
        return s;
      })();

    const textNodesToUpdate: Array<{ node: Text; orig: string; core: string }> = [];
    const attrTargets: Array<{ el: Element; attr: string; orig: string; core: string }> = [];
    const missingStrings = new Set<string>();

    // Include document.title in translation
    if (typeof document !== 'undefined') {
      if (originalDocTitleRef.current === null) {
        originalDocTitleRef.current = document.title;
      }
      const origTitle = originalDocTitleRef.current.trim();
      if (!isSourceLang && origTitle && !shouldSkipTranslatableText(origTitle)) {
        const cachedTitle = cache?.get(origTitle);
        if (cachedTitle) {
          if (document.title !== cachedTitle) document.title = cachedTitle;
        } else if (!failedSet.has(origTitle)) {
          missingStrings.add(origTitle);
        }
      }
    }

    // Seed core in-game Canvas strings once per language
    if (!isSourceLang && cache && !preseededLangsRef.current.has(targetLang)) {
      preseededLangsRef.current.add(targetLang);
      for (const s of CORE_GAME_CANVAS_STRINGS) {
        const clean = s.trim();
        if (clean && !shouldSkipTranslatableText(clean) && !cache.has(clean) && !failedSet.has(clean)) {
          missingStrings.add(clean);
        }
      }
    }

    // Drain any dynamically queued Canvas texts (Message Blocks, custom stage biome labels, etc.)
    if (!isSourceLang && cache) {
      for (const s of drainPendingCanvasTexts(targetLang)) {
        const clean = s.trim();
        if (clean && !shouldSkipTranslatableText(clean) && !cache.has(clean) && !failedSet.has(clean)) {
          missingStrings.add(clean);
        }
      }
    }

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    let current: Node | null = walker.currentNode;
    while (current) {
      if (current.nodeType === Node.TEXT_NODE) {
        const textNode = current as Text;
        const parentEl = textNode.parentElement;
        if (parentEl && !isElementTranslationBlocked(parentEl)) {
          const domVal = textNode.nodeValue ?? '';
          const lastApplied = lastAppliedTextMapRef.current.get(textNode);
          let orig = originalTextMapRef.current.get(textNode);
          if (orig === undefined || (lastApplied !== undefined && domVal !== lastApplied)) {
            orig = domVal;
            originalTextMapRef.current.set(textNode, orig);
          }

          const core = orig.trim();
          if (!shouldSkipTranslatableText(orig)) {
            if (isSourceLang) {
              if (domVal !== orig) {
                textNodesToUpdate.push({ node: textNode, orig, core });
              }
            } else {
              const cached = cache?.get(core);
              if (cached !== undefined) {
                const lead = orig.match(/^\s*/)?.[0] ?? '';
                const trail = orig.match(/\s*$/)?.[0] ?? '';
                const targetVal = `${lead}${cached}${trail}`;
                if (domVal !== targetVal) {
                  textNodesToUpdate.push({ node: textNode, orig, core });
                }
              } else if (!failedSet.has(core)) {
                missingStrings.add(core);
                textNodesToUpdate.push({ node: textNode, orig, core });
              }
            }
          }
        }
      } else if (current.nodeType === Node.ELEMENT_NODE) {
        const el = current as Element;
        if (!isElementTranslationBlocked(el)) {
          let origMap = originalAttrMapRef.current.get(el);
          let appliedMap = lastAppliedAttrMapRef.current.get(el);
          if (!origMap) {
            origMap = {};
            originalAttrMapRef.current.set(el, origMap);
          }
          if (!appliedMap) {
            appliedMap = {};
            lastAppliedAttrMapRef.current.set(el, appliedMap);
          }

          for (const attr of TRANSLATABLE_ATTRS) {
            const currentAttrVal = el.getAttribute(attr);
            if (currentAttrVal === null) continue;
            if (
              origMap[attr] === undefined ||
              (appliedMap[attr] !== undefined && currentAttrVal !== appliedMap[attr])
            ) {
              origMap[attr] = currentAttrVal;
            }
            const origAttr = origMap[attr];
            const coreAttr = origAttr.trim();
            if (!shouldSkipTranslatableText(origAttr)) {
              if (isSourceLang) {
                if (currentAttrVal !== origAttr) {
                  attrTargets.push({ el, attr, orig: origAttr, core: coreAttr });
                }
              } else {
                const cached = cache?.get(coreAttr);
                if (cached !== undefined) {
                  if (currentAttrVal !== cached) {
                    attrTargets.push({ el, attr, orig: origAttr, core: coreAttr });
                  }
                } else if (!failedSet.has(coreAttr)) {
                  missingStrings.add(coreAttr);
                  attrTargets.push({ el, attr, orig: origAttr, core: coreAttr });
                }
              }
            }
          }
        }
      }
      current = walker.nextNode();
    }

    const applyCachedToDom = () => {
      applyingDomRef.current = true;
      try {
        if (typeof document !== 'undefined' && originalDocTitleRef.current !== null) {
          const origTitle = originalDocTitleRef.current.trim();
          const nextTitle = isSourceLang
            ? originalDocTitleRef.current
            : cache?.get(origTitle) ?? originalDocTitleRef.current;
          if (document.title !== nextTitle) {
            document.title = nextTitle;
          }
        }

        for (const item of textNodesToUpdate) {
          const lead = item.orig.match(/^\s*/)?.[0] ?? '';
          const trail = item.orig.match(/\s*$/)?.[0] ?? '';
          const nextText = isSourceLang
            ? item.orig
            : cache?.has(item.core)
            ? `${lead}${cache.get(item.core)!}${trail}`
            : item.orig;
          if (item.node.isConnected && item.node.nodeValue !== nextText) {
            item.node.nodeValue = nextText;
            lastAppliedTextMapRef.current.set(item.node, nextText);
          }
        }
        for (const item of attrTargets) {
          const nextAttr = isSourceLang
            ? item.orig
            : cache?.get(item.core) ?? item.orig;
          if (item.el.isConnected && item.el.getAttribute(item.attr) !== nextAttr) {
            item.el.setAttribute(item.attr, nextAttr);
            const appliedMap = lastAppliedAttrMapRef.current.get(item.el) ?? {};
            appliedMap[item.attr] = nextAttr;
            lastAppliedAttrMapRef.current.set(item.el, appliedMap);
          }
        }
      } finally {
        applyingDomRef.current = false;
      }
    };

    applyCachedToDom();

    if (isSourceLang || missingStrings.size === 0 || !cache) {
      return;
    }

    if (activeAbortRef.current) {
      activeAbortRef.current.abort();
    }
    const controller = new AbortController();
    activeAbortRef.current = controller;

    const allMissing = Array.from(missingStrings);
    const meta = getLanguageMeta(targetLang);
    const CHUNK_SIZE = 55;
    const chunks: Array<Array<{ id: string; text: string }>> = [];
    for (let i = 0; i < allMissing.length; i += CHUNK_SIZE) {
      chunks.push(
        allMissing.slice(i, i + CHUNK_SIZE).map((text, idx) => ({ id: `t${i + idx}`, text }))
      );
    }

    setIsTranslating(true);
    try {
      let nextChunkIndex = 0;
      const CONCURRENCY = Math.min(3, chunks.length);
      const workers = Array.from({ length: CONCURRENCY }, async () => {
        while (nextChunkIndex < chunks.length) {
          if (controller.signal.aborted || languageRef.current !== targetLang) return;
          const batchItems = chunks[nextChunkIndex++];
          if (!batchItems) return;
          const result = await requestTranslateBatch(
            targetLang,
            meta.label,
            batchItems,
            controller.signal
          );
          if (controller.signal.aborted || languageRef.current !== targetLang) return;
          const idToSource = new Map(batchItems.map(b => [b.id, b.text]));
          for (const entry of result.translations) {
            const src = idToSource.get(entry.id);
            if (src && entry.translated) {
              cache.set(src, entry.translated);
            }
          }
          persistLanguageCache(targetLang);
          applyCachedToDom();
        }
      });

      await Promise.all(workers);
      if (languageRef.current === targetLang) {
        setTranslationError(null);
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      for (const s of allMissing) {
        failedSet.add(s);
      }
      setTranslationError(err?.message || 'Erro ao traduzir interface.');
    } finally {
      if (activeAbortRef.current === controller) {
        activeAbortRef.current = null;
        setIsTranslating(false);
      }
    }
  }, []);

  const scheduleScan = useCallback(
    (delayMs = 95) => {
      if (scanTimerRef.current) {
        clearTimeout(scanTimerRef.current);
      }
      scanTimerRef.current = setTimeout(() => {
        scanTimerRef.current = null;
        void applyAndTranslateRoot();
      }, delayMs);
    },
    [applyAndTranslateRoot]
  );

  // Listen for Canvas-discovered strings when language !== pt-BR
  useEffect(() => {
    return registerCanvasTextQueueListener(() => {
      if (languageRef.current !== DEFAULT_SOURCE_LANGUAGE) {
        scheduleScan(140);
      }
    });
  }, [scheduleScan]);

  // Trigger scan whenever language changes
  useEffect(() => {
    failedTextsRef.current.delete(languageCode);
    preseededLangsRef.current.delete(languageCode);
    clearCanvasTranslationAttempt(languageCode);
    if (activeAbortRef.current) {
      activeAbortRef.current.abort();
      activeAbortRef.current = null;
    }
    void applyAndTranslateRoot();
  }, [languageCode, applyAndTranslateRoot]);

  // Observe dynamic UI mounts (modals, dialogs, stage titles)
  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof MutationObserver === 'undefined') return;

    const observer = new MutationObserver((mutations) => {
      if (applyingDomRef.current) return;
      if (languageRef.current === DEFAULT_SOURCE_LANGUAGE) {
        return;
      }
      let hasRelevantMutation = false;
      for (const m of mutations) {
        if (m.type === 'childList' && (m.addedNodes.length > 0 || m.removedNodes.length > 0)) {
          const targetEl = m.target instanceof Element ? m.target : m.target.parentElement;
          if (!isElementTranslationBlocked(targetEl)) {
            hasRelevantMutation = true;
            break;
          }
        } else if (m.type === 'characterData') {
          const parentEl = m.target.parentElement;
          if (!isElementTranslationBlocked(parentEl)) {
            const textNode = m.target as Text;
            const lastApplied = lastAppliedTextMapRef.current.get(textNode);
            if (textNode.nodeValue !== lastApplied) {
              hasRelevantMutation = true;
              break;
            }
          }
        }
      }
      if (hasRelevantMutation) {
        scheduleScan(95);
      }
    });

    observer.observe(root, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    return () => {
      observer.disconnect();
      if (scanTimerRef.current) {
        clearTimeout(scanTimerRef.current);
      }
      if (activeAbortRef.current) {
        activeAbortRef.current.abort();
      }
    };
  }, [scheduleScan]);

  const contextValue = useMemo<TranslationContextValue>(
    () => ({
      languageCode,
      languageMeta: getLanguageMeta(languageCode),
      supportedLanguages: SUPPORTED_LANGUAGES,
      setLanguageCode,
      detectAndSetBrowserLanguage,
      isTranslating,
      translationError,
      clearTranslationError,
    }),
    [
      languageCode,
      setLanguageCode,
      detectAndSetBrowserLanguage,
      isTranslating,
      translationError,
      clearTranslationError,
    ]
  );

  return (
    <TranslationContext.Provider value={contextValue}>
      <div ref={rootRef} className="contents">
        {children}
      </div>
    </TranslationContext.Provider>
  );
};
