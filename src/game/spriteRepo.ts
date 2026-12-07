/**
 * Loads and indexes all exported PNG sprite image assets under src/game/spriteAssets/.
 * Uses Vite's import.meta.glob in browser builds and falls back to Node fs in CLI/test scripts.
 */

export type SpriteCategory =
  | 'characters'
  | 'characters_derived'
  | 'enemies'
  | 'tiles'
  | 'items'
  | 'scenery'
  | 'particles';

export interface SpriteAssetEntry {
  key: string;
  category: SpriteCategory;
  file: string;
  width: number;
  height: number;
  sheetX: number;
  sheetY: number;
}

export interface SpriteManifest {
  version: number;
  generatedAt: string;
  totalSprites: number;
  sheetWidth: number;
  sheetHeight: number;
  sheetFile: string;
  sprites: SpriteAssetEntry[];
}

const SPRITE_URL_MAP = new Map<string, string>();
let spritesheetUrlCache: string | null = null;
let loadedManifestCache: SpriteManifest | null = null;

function registerAssetUrl(relOrModPath: string, url: string) {
  const normalized = relOrModPath.replace(/\\/g, '/');
  const idx = normalized.indexOf('spriteAssets/');
  if (idx < 0) return;
  const subPath = normalized.slice(idx + 'spriteAssets/'.length);
  if (subPath === 'spritesheet.png') {
    spritesheetUrlCache = url;
    return;
  }
  const stem = subPath.split('/').pop()?.replace(/\.png$/i, '').trim() || '';
  if (!stem) return;
  SPRITE_URL_MAP.set(stem, url);
}

let loadedViaViteGlob = false;
try {
  const pngModules = import.meta.glob('./spriteAssets/**/*.png', {
    eager: true,
    import: 'default',
  }) as Record<string, string>;

  if (pngModules && typeof pngModules === 'object') {
    loadedViaViteGlob = true;
    for (const [modPath, assetUrl] of Object.entries(pngModules)) {
      if (typeof assetUrl === 'string') {
        registerAssetUrl(modPath, assetUrl);
      }
    }
  }

  const manifestModules = import.meta.glob('./spriteAssets/manifest.json', {
    eager: true,
    import: 'default',
  }) as Record<string, SpriteManifest>;
  if (manifestModules && typeof manifestModules === 'object') {
    const first = Object.values(manifestModules)[0];
    if (first && Array.isArray(first.sprites)) {
      loadedManifestCache = first;
    }
  }
} catch {
  // Node / tsx fallback below
}

if (!loadedViaViteGlob && typeof process !== 'undefined') {
  try {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const { fileURLToPath } = await import('node:url');
    const here = path.dirname(fileURLToPath(import.meta.url));
    const assetsDir = path.join(here, 'spriteAssets');
    const manifestPath = path.join(assetsDir, 'manifest.json');

    if (fs.existsSync(manifestPath)) {
      const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as SpriteManifest;
      loadedManifestCache = parsed;
      for (const entry of parsed.sprites) {
        const abs = path.join(assetsDir, entry.file);
        if (fs.existsSync(abs)) {
          const b64 = fs.readFileSync(abs).toString('base64');
          SPRITE_URL_MAP.set(entry.key, `data:image/png;base64,${b64}`);
        }
      }
      const sheetAbs = path.join(assetsDir, parsed.sheetFile || 'spritesheet.png');
      if (fs.existsSync(sheetAbs)) {
        const b64 = fs.readFileSync(sheetAbs).toString('base64');
        spritesheetUrlCache = `data:image/png;base64,${b64}`;
      }
    }
  } catch {
    // Ignore when fs/spriteAssets is unavailable
  }
}

export function getSpriteAssetUrl(key: string): string | null {
  return SPRITE_URL_MAP.get(key) ?? null;
}

export function getSpriteSheetUrl(): string | null {
  return spritesheetUrlCache;
}

export function getSpriteManifest(): SpriteManifest | null {
  return loadedManifestCache;
}

export function listLoadedSpriteAssetKeys(): string[] {
  return Array.from(SPRITE_URL_MAP.keys()).sort();
}

export function getLoadedSpriteAssetCount(): number {
  return SPRITE_URL_MAP.size;
}

export async function loadSpriteImageElement(key: string): Promise<HTMLImageElement | null> {
  if (typeof Image === 'undefined') return null;
  const url = getSpriteAssetUrl(key);
  if (!url) return null;
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}
