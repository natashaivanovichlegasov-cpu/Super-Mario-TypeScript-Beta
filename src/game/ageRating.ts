/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Item, ItemContent, MarioPower } from './types.ts';

export type AgeRatingChoice = 'unset' | 'under18' | 'adult18plus';

export interface AgeRatingSettings {
  ageChoice: AgeRatingChoice;
  replaceFemboyWithPeach: boolean;
}

export const AGE_RATING_STORAGE_KEY = 'smb_age_rating_v1';

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function resolveStorage(explicit?: StorageLike): StorageLike | undefined {
  if (explicit) return explicit;
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch {
    // Ignore storage access errors in headless/sandbox environments
  }
  return undefined;
}

export function getAgeRatingSettings(storage?: StorageLike): AgeRatingSettings {
  const store = resolveStorage(storage);
  if (!store) {
    return { ageChoice: 'unset', replaceFemboyWithPeach: false };
  }
  try {
    const raw = store.getItem(AGE_RATING_STORAGE_KEY);
    if (!raw) return { ageChoice: 'unset', replaceFemboyWithPeach: false };
    const parsed = JSON.parse(raw) as Partial<AgeRatingSettings>;
    const ageChoice: AgeRatingChoice =
      parsed.ageChoice === 'under18' || parsed.ageChoice === 'adult18plus'
        ? parsed.ageChoice
        : 'unset';
    const replaceFemboyWithPeach =
      ageChoice === 'under18' ? true : Boolean(parsed.replaceFemboyWithPeach);
    return { ageChoice, replaceFemboyWithPeach };
  } catch {
    return { ageChoice: 'unset', replaceFemboyWithPeach: false };
  }
}

export function saveAgeRatingSettings(
  settings: AgeRatingSettings,
  storage?: StorageLike
): AgeRatingSettings {
  const normalized: AgeRatingSettings = {
    ageChoice:
      settings.ageChoice === 'under18' || settings.ageChoice === 'adult18plus'
        ? settings.ageChoice
        : 'unset',
    replaceFemboyWithPeach:
      settings.ageChoice === 'under18' ? true : Boolean(settings.replaceFemboyWithPeach),
  };
  const store = resolveStorage(storage);
  if (store) {
    try {
      store.setItem(AGE_RATING_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // Ignore quota/sandbox errors
    }
  }
  return normalized;
}

export function setAgeRatingChoice(
  choice: 'under18' | 'adult18plus',
  storage?: StorageLike
): AgeRatingSettings {
  const next: AgeRatingSettings = {
    ageChoice: choice,
    replaceFemboyWithPeach: choice === 'under18',
  };
  return saveAgeRatingSettings(next, storage);
}

export function setReplaceFemboyWithPeach(
  enabled: boolean,
  storage?: StorageLike
): AgeRatingSettings {
  const curr = getAgeRatingSettings(storage);
  const nextChoice: AgeRatingChoice =
    curr.ageChoice === 'unset' ? (enabled ? 'under18' : 'adult18plus') : curr.ageChoice;
  const next: AgeRatingSettings = {
    ageChoice: enabled ? curr.ageChoice === 'under18' ? 'under18' : nextChoice : 'adult18plus',
    replaceFemboyWithPeach: Boolean(enabled),
  };
  return saveAgeRatingSettings(next, storage);
}

export function isFamilySafeModeEnabled(settings?: AgeRatingSettings | StorageLike): boolean {
  if (settings && 'ageChoice' in settings) {
    return settings.ageChoice === 'under18' || Boolean(settings.replaceFemboyWithPeach);
  }
  const resolved = getAgeRatingSettings(settings as StorageLike | undefined);
  return resolved.ageChoice === 'under18' || Boolean(resolved.replaceFemboyWithPeach);
}

export function isFemboyPowerDisabled(safeMode?: boolean): boolean {
  return safeMode !== undefined ? safeMode : isFamilySafeModeEnabled();
}

export function getPrincessDisplayTitle(
  safeMode: boolean = isFamilySafeModeEnabled()
): 'Princesa Peach' | 'Princesa Femboy' {
  return safeMode ? 'Princesa Peach' : 'Princesa Femboy';
}

export function getPrincessSpeakerLabel(
  safeMode: boolean = isFamilySafeModeEnabled()
): 'PRINCESA PEACH' | 'PRINCESA FEMBOY' {
  return safeMode ? 'PRINCESA PEACH' : 'PRINCESA FEMBOY';
}

export function getAgeRatingBadgeLabel(safeMode: boolean = isFamilySafeModeEnabled()): string {
  return safeMode ? 'LIVRE · Modo Família' : '16+ · Mensagens sugestivas';
}

export function sanitizeTextForAgeRating(
  text: string,
  safeMode: boolean = isFamilySafeModeEnabled()
): string {
  if (!safeMode || !text) return text;
  return text
    .replace(/PRINCESA FEMBOY/g, 'PRINCESA PEACH')
    .replace(/Princesa Femboy/gi, 'Princesa Peach')
    .replace(/princesa femboy/gi, 'Princesa Peach')
    .replace(/LAÇO FEMBOY/g, 'CAPA ESPECIAL')
    .replace(/Laço Femboy/gi, 'Capa Especial')
    .replace(/LOVE POINTS/g, 'PONTOS')
    .replace(/Love Points/g, 'Pontos')
    .replace(/love points/gi, 'pontos')
    .replace(/16\+\s*·\s*Mensagens sugestivas/gi, 'LIVRE · Modo Família')
    .replace(/\bCumming\b/gi, 'Life UP')
    .replace(/\bFEMBOY\b/g, 'PEACH')
    .replace(/\bFemboy\b/gi, 'Peach');
}

export function sanitizeMarioPowerForAgeRating(
  power: MarioPower,
  safeMode: boolean = isFamilySafeModeEnabled()
): MarioPower {
  if (safeMode && power === 'femboy') return 'cape';
  return power;
}

export function sanitizeItemTypeForAgeRating(
  itemType: Item['type'],
  safeMode: boolean = isFamilySafeModeEnabled()
): Item['type'] {
  if (safeMode && itemType === 'femboy') return 'feather';
  return itemType;
}

export function sanitizeItemContentForAgeRating(
  content: ItemContent,
  safeMode: boolean = isFamilySafeModeEnabled()
): ItemContent {
  if (safeMode && content === 'femboy') return 'feather';
  return content;
}
