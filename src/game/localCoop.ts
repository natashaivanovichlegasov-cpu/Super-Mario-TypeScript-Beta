/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { BlockTile, Enemy, Item, MarioPower, MarioState } from './types.ts';

export interface LocalCoopControls {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jump: boolean;
  spinJump: boolean;
  run: boolean;
}

export type LocalCoopAction = keyof LocalCoopControls;

export interface LocalCoopKeyInput {
  code?: string;
  key?: string;
  keyCode?: number;
}

export interface LocalCoopPlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  grounded: boolean;
  facing: 'left' | 'right';
  power: MarioPower;
  state: MarioState;
  animFrame: number;
  animTimer: number;
  invulnerableTimer: number;
  starTimer: number;
  coyoteFrames: number;
  jumpBufferFrames: number;
  spinJumpBufferFrames: number;
  fireCooldown: number;
  fireThrowTimer: number;
  alive: boolean;
  inBubble: boolean;
  bubbleTimer: number;
  respawnTimer: number;
  isSpinJumping: boolean;
  spinJumpTimer: number;
  onScreenName: string;
}

export interface LocalCoopStepEnv {
  tileSize: number;
  nesWidth: number;
  nesHeight: number;
  levelWidthPx: number;
  cameraX: number;
  isUnderwater: boolean;
  isIceLevel: boolean;
  windMode?: 'none' | 'left' | 'right';
  p1X: number;
  p1Y: number;
  p1Width: number;
  p1Height: number;
  p1Alive: boolean;
  p1Grounded: boolean;
  getTile: (tx: number, ty: number) => BlockTile | null | undefined;
  isBlockSolid: (tile: BlockTile | null | undefined) => boolean;
  isIceTile: (tile: BlockTile | null | undefined) => boolean;
  enemies: Enemy[];
  items: Item[];
  flagX: number;
  checkpoints: { x: number; respawnPos: { x: number; y: number } }[];
  activatedCheckpointIndices: Set<number>;
  onHitBlock: (tx: number, ty: number, tile: BlockTile, p2: LocalCoopPlayerState) => void;
  onShootFireball: (p2: LocalCoopPlayerState) => void;
  onCollectItem: (item: Item, p2: LocalCoopPlayerState) => void;
  onStompEnemy: (enemy: Enemy, p2: LocalCoopPlayerState) => void;
  onStarKillEnemy: (enemy: Enemy, p2: LocalCoopPlayerState) => void;
  onDamageP2: (p2: LocalCoopPlayerState, fatal: boolean) => void;
  onCheckpoint: (idx: number, cp: { x: number; respawnPos: { x: number; y: number } }, p2: LocalCoopPlayerState) => void;
  onGoalReached: (p2: LocalCoopPlayerState) => void;
  onJumpSound: (isBig: boolean, isSpin: boolean) => void;
  onBounceOnP1: () => void;
  onBubblePop: (p2: LocalCoopPlayerState) => void;
  onBubbleEnter: (p2: LocalCoopPlayerState, fromDeath: boolean) => void;
}

export function createDefaultLocalCoopControls(): LocalCoopControls {
  return {
    left: false,
    right: false,
    up: false,
    down: false,
    jump: false,
    spinJump: false,
    run: false,
  };
}

export function createInitialLocalCoopPlayer(
  x: number,
  y: number,
  power: MarioPower = 'small'
): LocalCoopPlayerState {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    grounded: false,
    facing: 'right',
    power,
    state: 'idle',
    animFrame: 0,
    animTimer: 0,
    invulnerableTimer: 90,
    starTimer: 0,
    coyoteFrames: 0,
    jumpBufferFrames: 0,
    spinJumpBufferFrames: 0,
    fireCooldown: 0,
    fireThrowTimer: 0,
    alive: true,
    inBubble: false,
    bubbleTimer: 0,
    respawnTimer: 0,
    isSpinJumping: false,
    spinJumpTimer: 0,
    onScreenName: 'P2',
  };
}

export function getLocalCoopP2Height(power: MarioPower, state: MarioState): number {
  if (power === 'small' || state === 'crouching') return 16;
  return 32;
}

const P1_CODES = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'Space',
  'KeyZ',
  'KeyF',
  'ShiftLeft',
  'KeyX',
  'KeyG',
  'KeyQ',
  'KeyC',
]);

const P2_CODE_TO_ACTION: Record<string, LocalCoopAction> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
  Enter: 'jump',
  NumpadEnter: 'jump',
  KeyI: 'jump',
  Slash: 'jump',
  Period: 'jump',
  ShiftRight: 'run',
  KeyO: 'run',
  Comma: 'run',
  KeyK: 'run',
  Numpad0: 'run',
  KeyU: 'spinJump',
  KeyL: 'spinJump',
  Semicolon: 'spinJump',
};

export function isLocalCoopP1Key(input: LocalCoopKeyInput): boolean {
  if (input.code && P1_CODES.has(input.code)) return true;
  if (input.key === ' ') return true;
  return false;
}

export function resolveLocalCoopP2Key(input: LocalCoopKeyInput): LocalCoopAction | null {
  if (input.code && P2_CODE_TO_ACTION[input.code]) {
    return P2_CODE_TO_ACTION[input.code];
  }
  switch (input.key) {
    case 'ArrowLeft':
      return 'left';
    case 'ArrowRight':
      return 'right';
    case 'ArrowUp':
      return 'up';
    case 'ArrowDown':
      return 'down';
    case 'Enter':
      return 'jump';
    default:
      return null;
  }
}

const luigiSpriteCache = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();

/**
 * Generates (and caches via WeakMap) a Luigi emerald-tinted sprite derived from
 * Mario's canvas sprite. Preserves exact alpha, Classic/HD/ULTRA HD scale,
 * skin tones, blue overalls, brown shoes/hair, eyes, and white gloves.
 */
export function getLuigiTintedSprite(source: HTMLCanvasElement): HTMLCanvasElement {
  if (!source || typeof document === 'undefined') return source;
  const cached = luigiSpriteCache.get(source);
  if (cached) return cached;

  try {
    const w = source.width;
    const h = source.height;
    if (w <= 0 || h <= 0) return source;

    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const octx = out.getContext('2d');
    if (!octx) return source;

    octx.drawImage(source, 0, 0);
    const img = octx.getImageData(0, 0, w, h);
    const data = img.data;

    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a < 20) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];

      // Target Mario's crimson/red cap & shirt hues while leaving skin tones (r>195, g>125, b>80) untouched
      const isStrongRed = r > 120 && r > g * 1.65 && r > b * 1.65;
      const isDarkRed = r > 80 && r <= 125 && g < 65 && b < 65 && r > g * 1.5;
      if (isStrongRed) {
        // Classic bright Luigi emerald (#18a830 range scaled smoothly by luminance)
        const lum = r / 216;
        data[i] = Math.min(255, Math.round(24 * lum + g * 0.18));
        data[i + 1] = Math.min(255, Math.round(176 * lum + 10));
        data[i + 2] = Math.min(255, Math.round(48 * lum + b * 0.12));
      } else if (isDarkRed) {
        // Deep shaded Luigi green (#0e6c20 range)
        const lum = r / 120;
        data[i] = Math.min(255, Math.round(14 * lum));
        data[i + 1] = Math.min(255, Math.round(108 * lum));
        data[i + 2] = Math.min(255, Math.round(32 * lum));
      }
    }

    octx.putImageData(img, 0, 0);
    luigiSpriteCache.set(source, out);
    return out;
  } catch {
    return source;
  }
}

export function enterLocalCoopBubble(
  p2: LocalCoopPlayerState,
  fromDeath: boolean,
  onBubbleEnter?: (p2: LocalCoopPlayerState, fromDeath: boolean) => void
): void {
  p2.inBubble = true;
  p2.bubbleTimer = 0;
  p2.vx = 0;
  p2.vy = 0;
  p2.grounded = false;
  p2.isSpinJumping = false;
  p2.spinJumpTimer = 0;
  p2.state = 'jumping';
  if (fromDeath) {
    p2.power = 'small';
    p2.starTimer = 0;
    p2.invulnerableTimer = 120;
  }
  onBubbleEnter?.(p2, fromDeath);
}

function rectsOverlap(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number
): boolean {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

export function stepLocalCoopPlayer(
  p2: LocalCoopPlayerState,
  prev: LocalCoopControls,
  controls: LocalCoopControls,
  env: LocalCoopStepEnv
): void {
  const tileSize = env.tileSize;
  const p2Width = 12;
  const hitOffsetX = 2;

  if (p2.invulnerableTimer > 0) p2.invulnerableTimer--;
  if (p2.starTimer > 0) p2.starTimer--;
  if (p2.fireCooldown > 0) p2.fireCooldown--;
  if (p2.fireThrowTimer > 0) p2.fireThrowTimer--;

  // --- Rescue Bubble Mode (floats smoothly to P1, pops on touch or timer) ---
  if (p2.inBubble) {
    p2.bubbleTimer++;
    const targetX = env.p1X + (p2.facing === 'right' ? -18 : 18);
    const targetY = Math.max(24, env.p1Y - 12);
    const dx = targetX - p2.x;
    const dy = targetY - p2.y;
    const dist = Math.hypot(dx, dy);

    const speed = dist > 90 ? 4.4 : 2.35;
    if (dist > 2) {
      p2.x += (dx / dist) * Math.min(speed, dist);
      p2.y += (dy / dist) * Math.min(speed, dist);
    }
    p2.y += Math.sin(p2.bubbleTimer * 0.14) * 0.4;
    p2.facing = env.p1X >= p2.x ? 'right' : 'left';
    p2.alive = true;

    const touchedP1 =
      env.p1Alive &&
      p2.bubbleTimer >= 24 &&
      rectsOverlap(p2.x, p2.y, 16, 16, env.p1X, env.p1Y, env.p1Width, env.p1Height);
    const jumpPop =
      (controls.jump && !prev.jump) || (controls.spinJump && !prev.spinJump);
    const closeEnoughToPop = dist < 44 && p2.bubbleTimer >= 42 && (jumpPop || p2.bubbleTimer >= 96);
    const forcePop = p2.bubbleTimer >= 165 && env.p1Alive;

    if (touchedP1 || closeEnoughToPop || forcePop) {
      p2.inBubble = false;
      p2.bubbleTimer = 0;
      p2.x = Math.max(env.cameraX + 4, Math.min(env.levelWidthPx - 20, p2.x));
      p2.vy = -2.2;
      p2.invulnerableTimer = Math.max(p2.invulnerableTimer, 90);
      p2.state = 'jumping';
      env.onBubblePop(p2);
    }
    return;
  }

  if (!p2.alive) {
    enterLocalCoopBubble(p2, true, env.onBubbleEnter);
    return;
  }

  // Off-screen leash: pull P2 into a rescue bubble when too far from P1 or behind the camera
  const distFromP1 = Math.abs(p2.x - env.p1X);
  const behindLeftEdge = p2.x < env.cameraX - 28;
  const farAheadRight = p2.x > env.cameraX + env.nesWidth + 28;
  if (env.p1Alive && (distFromP1 > 228 || behindLeftEdge || farAheadRight)) {
    enterLocalCoopBubble(p2, false, env.onBubbleEnter);
    return;
  }

  const prevHeight = getLocalCoopP2Height(p2.power, p2.state);
  const wantsCrouch = p2.power !== 'small' && controls.down && p2.grounded && !env.isUnderwater;
  const nextHeight = wantsCrouch ? 16 : p2.power === 'small' ? 16 : 32;

  if (nextHeight !== prevHeight) {
    p2.y += prevHeight - nextHeight;
  }
  const height = nextHeight;

  // Input buffering & coyote time
  const jumpJustPressed = controls.jump && !prev.jump;
  const spinJustPressed = controls.spinJump && !prev.spinJump;
  if (jumpJustPressed) p2.jumpBufferFrames = 6;
  else if (p2.jumpBufferFrames > 0) p2.jumpBufferFrames--;

  if (spinJustPressed) p2.spinJumpBufferFrames = 6;
  else if (p2.spinJumpBufferFrames > 0) p2.spinJumpBufferFrames--;

  if (p2.grounded) {
    p2.coyoteFrames = 6;
    p2.isSpinJumping = false;
    p2.spinJumpTimer = 0;
  } else if (p2.coyoteFrames > 0) {
    p2.coyoteFrames--;
  }

  // Ice check directly under P2's feet
  const feetTileY = Math.floor((p2.y + height + 1) / tileSize);
  const feetTileX = Math.floor((p2.x + 8) / tileSize);
  const standingTile = env.getTile(feetTileX, feetTileY);
  const onIce = env.isIceLevel || env.isIceTile(standingTile);

  // Horizontal movement
  const maxSpeed = env.isUnderwater
    ? controls.run
      ? 1.8
      : 1.35
    : controls.run
    ? 2.85
    : 1.85;
  const accel = p2.grounded
    ? onIce
      ? 0.08
      : controls.run
      ? 0.22
      : 0.16
    : 0.12;
  const decel = p2.grounded ? (onIce ? 0.045 : 0.18) : 0.05;

  if (!wantsCrouch) {
    if (controls.left && !controls.right) {
      p2.facing = 'left';
      if (p2.vx > 0 && p2.grounded) p2.vx -= accel * 1.65;
      else p2.vx -= accel;
    } else if (controls.right && !controls.left) {
      p2.facing = 'right';
      if (p2.vx < 0 && p2.grounded) p2.vx += accel * 1.65;
      else p2.vx += accel;
    } else {
      if (Math.abs(p2.vx) <= decel) p2.vx = 0;
      else p2.vx -= Math.sign(p2.vx) * decel;
    }
  } else if (p2.grounded) {
    if (Math.abs(p2.vx) <= decel) p2.vx = 0;
    else p2.vx -= Math.sign(p2.vx) * decel;
  }

  // Subtle Lunar Magic wind
  if (env.windMode === 'right') p2.vx += 0.025;
  else if (env.windMode === 'left') p2.vx -= 0.025;

  p2.vx = Math.max(-maxSpeed, Math.min(maxSpeed, p2.vx));

  // Fireball throw (Luigi Fire Power)
  const runJustPressed = controls.run && !prev.run;
  if (runJustPressed && p2.power === 'fire' && p2.fireCooldown <= 0) {
    p2.fireCooldown = 16;
    p2.fireThrowTimer = 8;
    env.onShootFireball(p2);
  }

  // Jump / Swim
  if (env.isUnderwater) {
    if (jumpJustPressed || spinJustPressed) {
      p2.vy = -2.25;
      p2.grounded = false;
      env.onJumpSound(p2.power !== 'small', false);
    }
    p2.vy += 0.085;
    if (p2.vy > 2.1) p2.vy = 2.1;
  } else {
    if (p2.coyoteFrames > 0 && (p2.jumpBufferFrames > 0 || p2.spinJumpBufferFrames > 0)) {
      const isSpin = p2.spinJumpBufferFrames > 0;
      const speedBonus = Math.min(0.65, Math.abs(p2.vx) * 0.22);
      p2.vy = (isSpin ? -4.55 : -4.95) - speedBonus;
      p2.grounded = false;
      p2.coyoteFrames = 0;
      p2.jumpBufferFrames = 0;
      p2.spinJumpBufferFrames = 0;
      p2.isSpinJumping = isSpin;
      p2.spinJumpTimer = isSpin ? 1 : 0;
      env.onJumpSound(p2.power !== 'small', isSpin);
    }

    // Variable jump height cut
    if (!controls.jump && !controls.spinJump && p2.vy < -2.1) {
      p2.vy *= 0.62;
    }

    // Gravity
    const gravity = p2.vy < 0 ? 0.21 : 0.34;
    p2.vy += gravity;
    if (p2.vy > 5.8) p2.vy = 5.8;
  }

  if (p2.isSpinJumping) p2.spinJumpTimer++;

  // --- Horizontal Collision ---
  p2.x += p2.vx;
  if (p2.x < 2) {
    p2.x = 2;
    p2.vx = 0;
  } else if (p2.x > env.levelWidthPx - 16) {
    p2.x = env.levelWidthPx - 16;
    p2.vx = 0;
  }

  const hTop = p2.y + 2;
  const hBottom = p2.y + height - 2;
  const minTyH = Math.floor(hTop / tileSize);
  const maxTyH = Math.floor(hBottom / tileSize);
  if (p2.vx > 0) {
    const rightEdge = p2.x + hitOffsetX + p2Width;
    const tx = Math.floor(rightEdge / tileSize);
    for (let ty = minTyH; ty <= maxTyH; ty++) {
      const tile = env.getTile(tx, ty);
      if (env.isBlockSolid(tile) && !tile?.invisible) {
        p2.x = tx * tileSize - (hitOffsetX + p2Width);
        p2.vx = 0;
        break;
      }
    }
  } else if (p2.vx < 0) {
    const leftEdge = p2.x + hitOffsetX;
    const tx = Math.floor(leftEdge / tileSize);
    for (let ty = minTyH; ty <= maxTyH; ty++) {
      const tile = env.getTile(tx, ty);
      if (env.isBlockSolid(tile) && !tile?.invisible) {
        p2.x = (tx + 1) * tileSize - hitOffsetX;
        p2.vx = 0;
        break;
      }
    }
  }

  // --- Vertical Collision ---
  p2.y += p2.vy;
  p2.grounded = false;

  const vLeft = p2.x + hitOffsetX + 1;
  const vRight = p2.x + hitOffsetX + p2Width - 1;
  const minTxV = Math.floor(vLeft / tileSize);
  const maxTxV = Math.floor(vRight / tileSize);

  if (p2.vy >= 0) {
    const footTy = Math.floor((p2.y + height) / tileSize);
    for (let tx = minTxV; tx <= maxTxV; tx++) {
      const tile = env.getTile(tx, footTy);
      if (env.isBlockSolid(tile) && !tile?.invisible) {
        p2.y = footTy * tileSize - height;
        p2.vy = 0;
        p2.grounded = true;
        break;
      }
    }
  } else if (p2.vy < 0) {
    const headTy = Math.floor(p2.y / tileSize);
    for (let tx = minTxV; tx <= maxTxV; tx++) {
      const tile = env.getTile(tx, headTy);
      if (tile && env.isBlockSolid(tile)) {
        p2.y = (headTy + 1) * tileSize;
        p2.vy = 0.6;
        env.onHitBlock(tx, headTy, tile, p2);
        break;
      }
    }
  }

  // --- Friendly head-bounce on P1 ---
  if (
    env.p1Alive &&
    p2.vy > 0.5 &&
    p2.y + height <= env.p1Y + 10 &&
    p2.y + height >= env.p1Y - 4 &&
    p2.x + hitOffsetX + p2Width > env.p1X + 2 &&
    p2.x + hitOffsetX < env.p1X + env.p1Width - 2
  ) {
    p2.y = env.p1Y - height;
    p2.vy = controls.jump || controls.spinJump ? -4.9 : -3.4;
    p2.grounded = false;
    env.onBounceOnP1();
  }

  // --- Pit Fall Rescue Bubble ---
  if (p2.y > env.nesHeight + 18) {
    env.onDamageP2(p2, true);
    enterLocalCoopBubble(p2, true, env.onBubbleEnter);
    return;
  }

  // --- Items pickup ---
  for (let i = 0; i < env.items.length; i++) {
    const item = env.items[i];
    if (!item || item.collected || item.emerging) continue;
    if (rectsOverlap(p2.x + hitOffsetX, p2.y, p2Width, height, item.x, item.y, 16, 16)) {
      item.collected = true;
      env.onCollectItem(item, p2);
    }
  }

  // --- Enemies collision ---
  for (let i = 0; i < env.enemies.length; i++) {
    const enemy = env.enemies[i];
    if (!enemy || !enemy.alive) continue;
    if (enemy.state === 'squashed' || enemy.state === 'flipped') continue;
    if (
      !rectsOverlap(
        p2.x + hitOffsetX,
        p2.y,
        p2Width,
        height,
        enemy.x + 1,
        enemy.y + 1,
        Math.max(8, enemy.width - 2),
        Math.max(8, enemy.height - 2)
      )
    ) {
      continue;
    }

    if (p2.starTimer > 0) {
      env.onStarKillEnemy(enemy, p2);
      continue;
    }

    const p2Bottom = p2.y + height;
    const isStomp =
      p2.vy > 0 &&
      p2Bottom - p2.vy <= enemy.y + enemy.height * 0.6 &&
      enemy.type !== 'piranha' &&
      enemy.type !== 'lava_bubble' &&
      enemy.type !== 'boo' &&
      enemy.type !== 'thwomp';

    if (isStomp) {
      p2.vy = controls.jump || controls.spinJump ? -4.75 : -3.15;
      p2.grounded = false;
      env.onStompEnemy(enemy, p2);
    } else if (p2.invulnerableTimer <= 0) {
      env.onDamageP2(p2, false);
    }
  }

  // --- Checkpoint trigger ---
  if (env.checkpoints.length > 0) {
    for (let idx = 0; idx < env.checkpoints.length; idx++) {
      const cp = env.checkpoints[idx];
      if (!env.activatedCheckpointIndices.has(idx) && p2.x >= cp.x) {
        env.onCheckpoint(idx, cp, p2);
      }
    }
  }

  // --- Flagpole / Goal trigger ---
  if (env.flagX > 0 && env.flagX < 99000 && p2.x + 12 >= env.flagX && p2.y < env.nesHeight) {
    env.onGoalReached(p2);
  }

  // --- Animation & Visual State ---
  if (wantsCrouch) {
    p2.state = 'crouching';
    p2.animFrame = 0;
  } else if (!p2.grounded) {
    p2.state = p2.vy > 0.2 && !env.isUnderwater ? 'falling' : 'jumping';
    p2.animTimer++;
    if (env.isUnderwater && p2.animTimer % 8 === 0) {
      p2.animFrame = (p2.animFrame + 1) % 3;
    }
  } else if (Math.abs(p2.vx) > 0.12) {
    const skidding =
      (controls.left && p2.vx > 0.7) || (controls.right && p2.vx < -0.7);
    p2.state = skidding ? 'skidding' : 'running';
    p2.animTimer++;
    const stepRate = Math.max(3, 8 - Math.floor(Math.abs(p2.vx) * 1.8));
    if (p2.animTimer >= stepRate) {
      p2.animTimer = 0;
      p2.animFrame = (p2.animFrame + 1) % 3;
    }
  } else {
    p2.state = 'idle';
    p2.animFrame = 0;
    p2.animTimer = 0;
  }
}
