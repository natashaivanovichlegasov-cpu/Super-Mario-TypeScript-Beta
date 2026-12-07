/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  getLoadedSpriteAssetCount,
  getSpriteAssetUrl,
  getSpriteSheetUrl,
  loadSpriteImageElement,
  SpriteCategory,
} from './spriteRepo.ts';

// NES Color Palette constants
export const NES_COLORS = {
  TRANSPARENT: 'transparent',
  BLACK: '#000000',
  WHITE: '#ffffff',
  
  // Mario Palette (Classic SMB1 NES)
  MARIO_RED: '#b83400',       // Cap and overalls
  MARIO_BROWN: '#6a4600',     // Hair, shirt, boots
  MARIO_SKIN: '#fc9838',      // Face and hands
  
  // Fire Mario
  FIRE_WHITE: '#fcfcfc',
  FIRE_RED: '#b83400',
  
  // Luigi (Bonus/alt)
  LUIGI_GREEN: '#00a800',
  LUIGI_WHITE: '#ffffff',
  
  // Enemies
  GOOMBA_DARK: '#682000',
  GOOMBA_LIGHT: '#a84400',
  GOOMBA_FOOT: '#000000',
  
  KOOPA_GREEN: '#00a800',
  KOOPA_LIGHT_GREEN: '#58d838',
  KOOPA_BELLY: '#f8d878',
  KOOPA_DARK: '#005000',
  
  PIRANHA_RED: '#d82800',
  PIRANHA_LIPS: '#ffffff',
  PIRANHA_STEM: '#00a800',
  
  // Environment
  SKY_BLUE: '#5c94fc',
  UNDERGROUND_BG: '#000000',
  
  GROUND_ORANGE: '#e45c10',
  GROUND_DARK: '#682400',
  GROUND_LIGHT: '#fcb478',
  
  BRICK_RED: '#b83400',
  BRICK_MORTAR: '#000000',
  BRICK_HIGHLIGHT: '#f89440',
  
  QUESTION_BG: '#fc9838',
  QUESTION_DARK: '#883800',
  QUESTION_MARK: '#682000',
  QUESTION_EMPTY: '#8c5020',
  
  HARD_BLOCK_LIGHT: '#fcb478',
  HARD_BLOCK_DARK: '#000000',
  
  PIPE_GREEN: '#00a800',
  PIPE_LIGHT: '#80d010',
  PIPE_DARK: '#005000',
  
  CASTLE_BRICK: '#d8d8d8',
  CASTLE_SHADOW: '#707070',
  CASTLE_BLACK: '#000000',
  
  COIN_GOLD: '#f8b800',
  COIN_LIGHT: '#fce078',
  COIN_DARK: '#884400',
  
  CLOUD_WHITE: '#ffffff',
  CLOUD_BORDER: '#000000',
  CLOUD_BLUE: '#a8c8fc',
  
  HILL_GREEN: '#00a800',
  HILL_BORDER: '#000000',
  HILL_SPOTS: '#006800',
};

// Helper to create an offscreen canvas of given size
function createOffscreen(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [canvas, ctx];
}

// Draw a pixel grid where each character in pattern maps to a color
function drawPixelGrid(
  ctx: CanvasRenderingContext2D, 
  pattern: string[], 
  colorMap: Record<string, string>,
  offsetX = 0,
  offsetY = 0,
  scale = 1
) {
  for (let y = 0; y < pattern.length; y++) {
    const row = pattern[y];
    for (let x = 0; x < row.length; x++) {
      const char = row[x];
      const color = colorMap[char];
      if (color && color !== 'transparent') {
        ctx.fillStyle = color;
        ctx.fillRect(offsetX + x * scale, offsetY + y * scale, scale, scale);
      }
    }
  }
}

// Cache of rendered sprites
export class SpriteAtlas {
  private static instance: SpriteAtlas;
  
  // Small Mario (16x16)
  public marioSmallIdle!: HTMLCanvasElement;
  public marioSmallRun1!: HTMLCanvasElement;
  public marioSmallRun2!: HTMLCanvasElement;
  public marioSmallRun3!: HTMLCanvasElement;
  public marioSmallJump!: HTMLCanvasElement;
  public marioSmallSkid!: HTMLCanvasElement;
  public marioSmallSlide!: HTMLCanvasElement;
  public marioSmallDead!: HTMLCanvasElement;

  // Super Mario (16x32)
  public marioSuperIdle!: HTMLCanvasElement;
  public marioSuperRun1!: HTMLCanvasElement;
  public marioSuperRun2!: HTMLCanvasElement;
  public marioSuperRun3!: HTMLCanvasElement;
  public marioSuperJump!: HTMLCanvasElement;
  public marioSuperSkid!: HTMLCanvasElement;
  public marioSuperCrouch!: HTMLCanvasElement;
  public marioSuperSlide!: HTMLCanvasElement;

  // Fire Mario (16x32)
  public marioFireIdle!: HTMLCanvasElement;
  public marioFireRun1!: HTMLCanvasElement;
  public marioFireRun2!: HTMLCanvasElement;
  public marioFireRun3!: HTMLCanvasElement;
  public marioFireJump!: HTMLCanvasElement;
  public marioFireSkid!: HTMLCanvasElement;
  public marioFireCrouch!: HTMLCanvasElement;
  public marioFireSlide!: HTMLCanvasElement;

  // Tanooki Mario (16x32 and Tail Spin 24x32)
  public marioTanookiIdle!: HTMLCanvasElement;
  public marioTanookiRun1!: HTMLCanvasElement;
  public marioTanookiRun2!: HTMLCanvasElement;
  public marioTanookiRun3!: HTMLCanvasElement;
  public marioTanookiJump!: HTMLCanvasElement;
  public marioTanookiSkid!: HTMLCanvasElement;
  public marioTanookiCrouch!: HTMLCanvasElement;
  public marioTanookiSlide!: HTMLCanvasElement;
  public marioTanookiTailSpin1!: HTMLCanvasElement;
  public marioTanookiTailSpin2!: HTMLCanvasElement;
  public marioTanookiTailSpin3!: HTMLCanvasElement;
  public marioTanookiTailSpin4!: HTMLCanvasElement;
  public marioTanookiFlutter1!: HTMLCanvasElement;
  public marioTanookiFlutter2!: HTMLCanvasElement;
  public marioTanookiStatue!: HTMLCanvasElement;

  // WazzimaGiygg ("Mario Verde") Sprites
  public wazzimaSmallIdle!: HTMLCanvasElement;
  public wazzimaSmallRun1!: HTMLCanvasElement;
  public wazzimaSmallRun2!: HTMLCanvasElement;
  public wazzimaSmallRun3!: HTMLCanvasElement;
  public wazzimaSmallJump!: HTMLCanvasElement;
  public wazzimaSmallSkid!: HTMLCanvasElement;
  public wazzimaSmallSlide!: HTMLCanvasElement;
  public wazzimaSmallDead!: HTMLCanvasElement;

  public wazzimaSuperIdle!: HTMLCanvasElement;
  public wazzimaSuperRun1!: HTMLCanvasElement;
  public wazzimaSuperRun2!: HTMLCanvasElement;
  public wazzimaSuperRun3!: HTMLCanvasElement;
  public wazzimaSuperJump!: HTMLCanvasElement;
  public wazzimaSuperSkid!: HTMLCanvasElement;
  public wazzimaSuperCrouch!: HTMLCanvasElement;
  public wazzimaSuperSlide!: HTMLCanvasElement;

  public wazzimaFireIdle!: HTMLCanvasElement;
  public wazzimaFireRun1!: HTMLCanvasElement;
  public wazzimaFireRun2!: HTMLCanvasElement;
  public wazzimaFireRun3!: HTMLCanvasElement;
  public wazzimaFireJump!: HTMLCanvasElement;
  public wazzimaFireSkid!: HTMLCanvasElement;
  public wazzimaFireCrouch!: HTMLCanvasElement;
  public wazzimaFireSlide!: HTMLCanvasElement;

  public wazzimaTanookiIdle!: HTMLCanvasElement;
  public wazzimaTanookiRun1!: HTMLCanvasElement;
  public wazzimaTanookiRun2!: HTMLCanvasElement;
  public wazzimaTanookiRun3!: HTMLCanvasElement;
  public wazzimaTanookiJump!: HTMLCanvasElement;
  public wazzimaTanookiSkid!: HTMLCanvasElement;
  public wazzimaTanookiCrouch!: HTMLCanvasElement;
  public wazzimaTanookiSlide!: HTMLCanvasElement;
  public wazzimaTanookiTailSpin1!: HTMLCanvasElement;
  public wazzimaTanookiTailSpin2!: HTMLCanvasElement;
  public wazzimaTanookiTailSpin3!: HTMLCanvasElement;
  public wazzimaTanookiTailSpin4!: HTMLCanvasElement;
  public wazzimaTanookiFlutter1!: HTMLCanvasElement;
  public wazzimaTanookiFlutter2!: HTMLCanvasElement;
  public wazzimaTanookiStatue!: HTMLCanvasElement;

  // Femboy Mario (16x32 - 2x Jump Height)
  public marioFemboyIdle!: HTMLCanvasElement;
  public marioFemboyRun1!: HTMLCanvasElement;
  public marioFemboyRun2!: HTMLCanvasElement;
  public marioFemboyRun3!: HTMLCanvasElement;
  public marioFemboyJump!: HTMLCanvasElement;
  public marioFemboySkid!: HTMLCanvasElement;
  public marioFemboyCrouch!: HTMLCanvasElement;
  public marioFemboySlide!: HTMLCanvasElement;

  public wazzimaFemboyIdle!: HTMLCanvasElement;
  public wazzimaFemboyRun1!: HTMLCanvasElement;
  public wazzimaFemboyRun2!: HTMLCanvasElement;
  public wazzimaFemboyRun3!: HTMLCanvasElement;
  public wazzimaFemboyJump!: HTMLCanvasElement;
  public wazzimaFemboySkid!: HTMLCanvasElement;
  public wazzimaFemboyCrouch!: HTMLCanvasElement;
  public wazzimaFemboySlide!: HTMLCanvasElement;

  // Cape Mario / Cape WazzimaGiygg (16x32 - Golden Cape Feather)
  public marioCapeIdle!: HTMLCanvasElement;
  public marioCapeRun1!: HTMLCanvasElement;
  public marioCapeRun2!: HTMLCanvasElement;
  public marioCapeRun3!: HTMLCanvasElement;
  public marioCapeJump!: HTMLCanvasElement;
  public marioCapeGlide1!: HTMLCanvasElement;
  public marioCapeGlide2!: HTMLCanvasElement;
  public marioCapeSpin1!: HTMLCanvasElement;
  public marioCapeSpin2!: HTMLCanvasElement;
  public marioCapeSkid!: HTMLCanvasElement;
  public marioCapeCrouch!: HTMLCanvasElement;
  public marioCapeSlide!: HTMLCanvasElement;

  public wazzimaCapeIdle!: HTMLCanvasElement;
  public wazzimaCapeRun1!: HTMLCanvasElement;
  public wazzimaCapeRun2!: HTMLCanvasElement;
  public wazzimaCapeRun3!: HTMLCanvasElement;
  public wazzimaCapeJump!: HTMLCanvasElement;
  public wazzimaCapeGlide1!: HTMLCanvasElement;
  public wazzimaCapeGlide2!: HTMLCanvasElement;
  public wazzimaCapeSpin1!: HTMLCanvasElement;
  public wazzimaCapeSpin2!: HTMLCanvasElement;
  public wazzimaCapeSkid!: HTMLCanvasElement;
  public wazzimaCapeCrouch!: HTMLCanvasElement;
  public wazzimaCapeSlide!: HTMLCanvasElement;

  // Helper to obtain the correct sprite for any character (Mario or WazzimaGiygg)
  public getCharacterSprite(
    character: 'mario' | 'wazzima',
    power: 'small' | 'super' | 'fire' | 'tanooki' | 'femboy' | 'cape',
    state: string,
    animFrame: number,
    options: {
      isStatue?: boolean;
      tailWhipTimer?: number;
      isFluttering?: boolean;
      marioVx?: number;
      isSpinning?: boolean;
      spinTimer?: number;
      isCarrying?: boolean;
      onYoshi?: boolean;
      yoshiTongue?: boolean;
      isCrouchingOnYoshi?: boolean;
    } = {}
  ): HTMLCanvasElement {
    const isW = character === 'wazzima';
    const isStatue = !!options.isStatue;
    const tailWhipTimer = options.tailWhipTimer || 0;
    const isFluttering = !!options.isFluttering;
    const marioVx = options.marioVx || 0;
    const isSpinning = !!options.isSpinning;
    const spinTimer = options.spinTimer || 0;
    const isCarrying = !!options.isCarrying;
    const onYoshi = !!options.onYoshi;
    const yoshiTongue = !!options.yoshiTongue;
    const isCrouchingOnYoshi = !!options.isCrouchingOnYoshi;

    if (state === 'dead') {
      return isW ? this.wazzimaSmallDead : this.marioSmallDead;
    }

    if (
      onYoshi &&
      state !== 'pole_slide' &&
      !isStatue &&
      tailWhipTimer <= 0 &&
      !isSpinning
    ) {
      return this.getDerivedYoshiRiderSprite(character, power, state, isCrouchingOnYoshi, yoshiTongue);
    }

    if (
      isCarrying &&
      !onYoshi &&
      state !== 'pole_slide' &&
      !isStatue &&
      tailWhipTimer <= 0 &&
      !isSpinning
    ) {
      return this.getDerivedCarryingSprite(character, power, state, animFrame, marioVx);
    }

    if (power === 'tanooki') {
      if (isStatue) return isW ? this.wazzimaTanookiStatue : this.marioTanookiStatue;
      if (tailWhipTimer > 0) {
        const spinStep = Math.min(3, Math.floor((18 - tailWhipTimer) / 4.5));
        const spins = isW
          ? [this.wazzimaTanookiTailSpin1, this.wazzimaTanookiTailSpin2, this.wazzimaTanookiTailSpin3, this.wazzimaTanookiTailSpin4]
          : [this.marioTanookiTailSpin1, this.marioTanookiTailSpin2, this.marioTanookiTailSpin3, this.marioTanookiTailSpin4];
        return spins[spinStep];
      }
      if (isSpinning) {
        const spinStep = Math.floor(spinTimer / 3) % 4;
        const spins = isW
          ? [this.wazzimaTanookiTailSpin1, this.wazzimaTanookiTailSpin2, this.wazzimaTanookiTailSpin3, this.wazzimaTanookiTailSpin4]
          : [this.marioTanookiTailSpin1, this.marioTanookiTailSpin2, this.marioTanookiTailSpin3, this.marioTanookiTailSpin4];
        return spins[spinStep];
      }
      if (isFluttering) {
        const flutter = Math.floor((Date.now() / 90) % 2) === 0;
        if (isW) return flutter ? this.wazzimaTanookiFlutter1 : this.wazzimaTanookiFlutter2;
        return flutter ? this.marioTanookiFlutter1 : this.marioTanookiFlutter2;
      }
      if (state === 'crouching') return isW ? this.wazzimaTanookiCrouch : this.marioTanookiCrouch;
      if (state === 'jumping' || state === 'falling') return isW ? this.wazzimaTanookiJump : this.marioTanookiJump;
      if (state === 'skidding') return isW ? this.wazzimaTanookiSkid : this.marioTanookiSkid;
      if (state === 'pole_slide') return isW ? this.wazzimaTanookiSlide : this.marioTanookiSlide;
      if (Math.abs(marioVx) > 0.1 || state === 'castle_walk') {
        const frames = isW
          ? [this.wazzimaTanookiRun1, this.wazzimaTanookiRun2, this.wazzimaTanookiRun3]
          : [this.marioTanookiRun1, this.marioTanookiRun2, this.marioTanookiRun3];
        return frames[animFrame % 3];
      }
      return isW ? this.wazzimaTanookiIdle : this.marioTanookiIdle;
    }

    if (power === 'small') {
      if (state === 'jumping' || state === 'falling') return isW ? this.wazzimaSmallJump : this.marioSmallJump;
      if (state === 'skidding') return isW ? this.wazzimaSmallSkid : this.marioSmallSkid;
      if (state === 'pole_slide') return isW ? this.wazzimaSmallSlide : this.marioSmallSlide;
      if (Math.abs(marioVx) > 0.1 || state === 'castle_walk') {
        const frames = isW
          ? [this.wazzimaSmallRun1, this.wazzimaSmallRun2, this.wazzimaSmallRun3]
          : [this.marioSmallRun1, this.marioSmallRun2, this.marioSmallRun3];
        return frames[animFrame % 3];
      }
      return isW ? this.wazzimaSmallIdle : this.marioSmallIdle;
    }

    if (power === 'super') {
      if (state === 'crouching') return isW ? this.wazzimaSuperCrouch : this.marioSuperCrouch;
      if (state === 'jumping' || state === 'falling') return isW ? this.wazzimaSuperJump : this.marioSuperJump;
      if (state === 'skidding') return isW ? this.wazzimaSuperSkid : this.marioSuperSkid;
      if (state === 'pole_slide') return isW ? this.wazzimaSuperSlide : this.marioSuperSlide;
      if (Math.abs(marioVx) > 0.1 || state === 'castle_walk') {
        const frames = isW
          ? [this.wazzimaSuperRun1, this.wazzimaSuperRun2, this.wazzimaSuperRun3]
          : [this.marioSuperRun1, this.marioSuperRun2, this.marioSuperRun3];
        return frames[animFrame % 3];
      }
      return isW ? this.wazzimaSuperIdle : this.marioSuperIdle;
    }

    if (power === 'femboy') {
      if (state === 'crouching') return isW ? this.wazzimaFemboyCrouch : this.marioFemboyCrouch;
      if (state === 'jumping' || state === 'falling') return isW ? this.wazzimaFemboyJump : this.marioFemboyJump;
      if (state === 'skidding') return isW ? this.wazzimaFemboySkid : this.marioFemboySkid;
      if (state === 'pole_slide') return isW ? this.wazzimaFemboySlide : this.marioFemboySlide;
      if (Math.abs(marioVx) > 0.1 || state === 'castle_walk') {
        const frames = isW
          ? [this.wazzimaFemboyRun1, this.wazzimaFemboyRun2, this.wazzimaFemboyRun3]
          : [this.marioFemboyRun1, this.marioFemboyRun2, this.marioFemboyRun3];
        return frames[animFrame % 3];
      }
      return isW ? this.wazzimaFemboyIdle : this.marioFemboyIdle;
    }

    if (power === 'cape') {
      if (tailWhipTimer > 0) {
        const spinStep = Math.floor(tailWhipTimer / 4) % 2;
        if (isW) return spinStep === 0 ? this.wazzimaCapeSpin1 : this.wazzimaCapeSpin2;
        return spinStep === 0 ? this.marioCapeSpin1 : this.marioCapeSpin2;
      }
      if (isSpinning) {
        const spinStep = Math.floor(spinTimer / 3) % 2;
        if (isW) return spinStep === 0 ? this.wazzimaCapeSpin1 : this.wazzimaCapeSpin2;
        return spinStep === 0 ? this.marioCapeSpin1 : this.marioCapeSpin2;
      }
      if (isFluttering) {
        const billow = Math.floor((Date.now() / 85) % 2) === 0;
        if (isW) return billow ? this.wazzimaCapeGlide1 : this.wazzimaCapeGlide2;
        return billow ? this.marioCapeGlide1 : this.marioCapeGlide2;
      }
      if (state === 'crouching') return isW ? this.wazzimaCapeCrouch : this.marioCapeCrouch;
      if (state === 'jumping' || state === 'falling') return isW ? this.wazzimaCapeJump : this.marioCapeJump;
      if (state === 'skidding') return isW ? this.wazzimaCapeSkid : this.marioCapeSkid;
      if (state === 'pole_slide') return isW ? this.wazzimaCapeSlide : this.marioCapeSlide;
      if (Math.abs(marioVx) > 0.1 || state === 'castle_walk') {
        const frames = isW
          ? [this.wazzimaCapeRun1, this.wazzimaCapeRun2, this.wazzimaCapeRun3]
          : [this.marioCapeRun1, this.marioCapeRun2, this.marioCapeRun3];
        return frames[animFrame % 3];
      }
      return isW ? this.wazzimaCapeIdle : this.marioCapeIdle;
    }

    // Fire power
    if (state === 'crouching') return isW ? this.wazzimaFireCrouch : this.marioFireCrouch;
    if (state === 'jumping' || state === 'falling') return isW ? this.wazzimaFireJump : this.marioFireJump;
    if (state === 'skidding') return isW ? this.wazzimaFireSkid : this.marioFireSkid;
    if (state === 'pole_slide') return isW ? this.wazzimaFireSlide : this.marioFireSlide;
    if (Math.abs(marioVx) > 0.1 || state === 'castle_walk') {
      const frames = isW
        ? [this.wazzimaFireRun1, this.wazzimaFireRun2, this.wazzimaFireRun3]
        : [this.marioFireRun1, this.marioFireRun2, this.marioFireRun3];
      return frames[animFrame % 3];
    }
    return isW ? this.wazzimaFireIdle : this.marioFireIdle;
  }

  // Enemies
  public goombaWalk1!: HTMLCanvasElement;
  public goombaWalk2!: HTMLCanvasElement;
  public goombaSquashed!: HTMLCanvasElement;
  
  public koopaWalk1!: HTMLCanvasElement;
  public koopaWalk2!: HTMLCanvasElement;
  public koopaShell!: HTMLCanvasElement;

  public redKoopaWalk1!: HTMLCanvasElement;
  public redKoopaWalk2!: HTMLCanvasElement;
  public redKoopaShell!: HTMLCanvasElement;

  public paratroopa1!: HTMLCanvasElement;
  public paratroopa2!: HTMLCanvasElement;

  public hammerBroWalk1!: HTMLCanvasElement;
  public hammerBroWalk2!: HTMLCanvasElement;
  public hammerBroThrow!: HTMLCanvasElement;
  public hammerFrames: HTMLCanvasElement[] = [];
  
  public piranha1!: HTMLCanvasElement;
  public piranha2!: HTMLCanvasElement;

  public blooper1!: HTMLCanvasElement;
  public blooper2!: HTMLCanvasElement;
  public cheepCheep1!: HTMLCanvasElement;
  public cheepCheep2!: HTMLCanvasElement;
  public fastCheep1!: HTMLCanvasElement;
  public fastCheep2!: HTMLCanvasElement;
  public bulletBill!: HTMLCanvasElement;
  public bowser1!: HTMLCanvasElement;
  public bowser2!: HTMLCanvasElement;
  public lavaBubble1!: HTMLCanvasElement;
  public lavaBubble2!: HTMLCanvasElement;

  public booChase!: HTMLCanvasElement;
  public booShy!: HTMLCanvasElement;
  public dryBonesWalk1!: HTMLCanvasElement;
  public dryBonesWalk2!: HTMLCanvasElement;
  public dryBonesCrumbled!: HTMLCanvasElement;
  public spiny1!: HTMLCanvasElement;
  public spiny2!: HTMLCanvasElement;
  public buzzyBeetle1!: HTMLCanvasElement;
  public buzzyBeetle2!: HTMLCanvasElement;
  public buzzyShell!: HTMLCanvasElement;
  public montyMole1!: HTMLCanvasElement;
  public montyMole2!: HTMLCanvasElement;
  public charginChuck1!: HTMLCanvasElement;
  public charginChuck2!: HTMLCanvasElement;
  public rexTall1!: HTMLCanvasElement;
  public rexTall2!: HTMLCanvasElement;
  public rexSquished1!: HTMLCanvasElement;
  public rexSquished2!: HTMLCanvasElement;
  public thwompIdle!: HTMLCanvasElement;
  public thwompAngry!: HTMLCanvasElement;

  public spikeTop1!: HTMLCanvasElement;
  public spikeTop2!: HTMLCanvasElement;
  public bobOmb1!: HTMLCanvasElement;
  public bobOmb2!: HTMLCanvasElement;
  public bobOmbLit1!: HTMLCanvasElement;
  public bobOmbLit2!: HTMLCanvasElement;
  public paraGoomba1!: HTMLCanvasElement;
  public paraGoomba2!: HTMLCanvasElement;
  public swoopHang!: HTMLCanvasElement;
  public swoopFly1!: HTMLCanvasElement;
  public swoopFly2!: HTMLCanvasElement;
  public pokey1!: HTMLCanvasElement;
  public pokey2!: HTMLCanvasElement;
  public lakitu1!: HTMLCanvasElement;
  public lakitu2!: HTMLCanvasElement;
  public magikoopa1!: HTMLCanvasElement;
  public magikoopaCast!: HTMLCanvasElement;
  public wiggler1!: HTMLCanvasElement;
  public wiggler2!: HTMLCanvasElement;
  public wigglerAngry1!: HTMLCanvasElement;
  public wigglerAngry2!: HTMLCanvasElement;
  public torpedoTed1!: HTMLCanvasElement;
  public torpedoTed2!: HTMLCanvasElement;
  public boomBoom1!: HTMLCanvasElement;
  public boomBoom2!: HTMLCanvasElement;
  public boomBoomSpin!: HTMLCanvasElement;
  public galoomba1!: HTMLCanvasElement;
  public galoomba2!: HTMLCanvasElement;
  public galoombaFlipped!: HTMLCanvasElement;
  public chainChomp1!: HTMLCanvasElement;
  public chainChomp2!: HTMLCanvasElement;
  public shyGuy1!: HTMLCanvasElement;
  public shyGuy2!: HTMLCanvasElement;
  public koopatrol1!: HTMLCanvasElement;
  public koopatrol2!: HTMLCanvasElement;
  public koopatrolShell!: HTMLCanvasElement;
  public fireBro1!: HTMLCanvasElement;
  public fireBro2!: HTMLCanvasElement;
  public boomerangBro1!: HTMLCanvasElement;
  public boomerangBro2!: HTMLCanvasElement;
  public fuzzy1!: HTMLCanvasElement;
  public fuzzy2!: HTMLCanvasElement;
  public sumoBro1!: HTMLCanvasElement;
  public sumoBro2!: HTMLCanvasElement;
  public urchin1!: HTMLCanvasElement;
  public urchin2!: HTMLCanvasElement;
  public bowserJr1!: HTMLCanvasElement;
  public bowserJr2!: HTMLCanvasElement;
  public bowserJrShell!: HTMLCanvasElement;

  // Tiles (16x16)
  public tileGround!: HTMLCanvasElement;
  public tileGroundUnderground!: HTMLCanvasElement;
  public tileBrick!: HTMLCanvasElement;
  public tileBrickUnderground!: HTMLCanvasElement;
  public tileCoral!: HTMLCanvasElement;
  public tileSeaGround!: HTMLCanvasElement;
  public tileGhostFloor!: HTMLCanvasElement;
  public tileGhostBrick!: HTMLCanvasElement;
  public tileLavaFrames: HTMLCanvasElement[] = [];
  public tileBridge!: HTMLCanvasElement;
  public tileAxeFrames: HTMLCanvasElement[] = [];
  public tileQuestionFrames: HTMLCanvasElement[] = [];
  public tileQuestionEmpty!: HTMLCanvasElement;
  public tileHardBlock!: HTMLCanvasElement;
  public tileExclamYellowLocked!: HTMLCanvasElement;
  public tileExclamYellowActive!: HTMLCanvasElement;
  public tileYellowSwitch!: HTMLCanvasElement;
  public tileYellowSwitchPressed!: HTMLCanvasElement;
  public tileExclamGreenLocked!: HTMLCanvasElement;
  public tileExclamGreenActive!: HTMLCanvasElement;
  public tileGreenSwitch!: HTMLCanvasElement;
  public tileGreenSwitchPressed!: HTMLCanvasElement;
  public tileExclamRedLocked!: HTMLCanvasElement;
  public tileExclamRedActive!: HTMLCanvasElement;
  public tileRedSwitch!: HTMLCanvasElement;
  public tileRedSwitchPressed!: HTMLCanvasElement;
  public tileExclamPinkLocked!: HTMLCanvasElement;
  public tileExclamPinkActive!: HTMLCanvasElement;
  public tilePinkSwitch!: HTMLCanvasElement;
  public tilePinkSwitchPressed!: HTMLCanvasElement;
  public tileExclamBlueLocked!: HTMLCanvasElement;
  public tileExclamBlueActive!: HTMLCanvasElement;
  public tileBlueSwitch!: HTMLCanvasElement;
  public tileBlueSwitchPressed!: HTMLCanvasElement;
  public tileGrassGround!: HTMLCanvasElement;
  public tileDirt!: HTMLCanvasElement;
  public tileSandGround!: HTMLCanvasElement;
  public tileSandstoneBrick!: HTMLCanvasElement;
  public tileSnowGround!: HTMLCanvasElement;
  public tileIceBlock!: HTMLCanvasElement;
  public tileWoodPlank!: HTMLCanvasElement;
  public tileMossStone!: HTMLCanvasElement;
  public tileCloudBlock!: HTMLCanvasElement;
  public tileObsidianBrick!: HTMLCanvasElement;
  public tileNoteBlock!: HTMLCanvasElement;
  public tileTurnBlock!: HTMLCanvasElement;
  public tileTurnBlockSpinFrames: HTMLCanvasElement[] = [];
  public tileMessageBlock!: HTMLCanvasElement;
  
  // Pipes
  public pipeTopLeft!: HTMLCanvasElement;
  public pipeTopRight!: HTMLCanvasElement;
  public pipeBodyLeft!: HTMLCanvasElement;
  public pipeBodyRight!: HTMLCanvasElement;
  public pipeHorizTop!: HTMLCanvasElement;
  public pipeHorizBottom!: HTMLCanvasElement;
  public pipeHorizRightTop!: HTMLCanvasElement;
  public pipeHorizRightBottom!: HTMLCanvasElement;

  // Items
  public itemMushroomSuper!: HTMLCanvasElement;
  public itemMushroom1Up!: HTMLCanvasElement;
  public itemFireFlowerFrames: HTMLCanvasElement[] = [];
  public itemStarFrames: HTMLCanvasElement[] = [];
  public itemCoinFrames: HTMLCanvasElement[] = [];
  public itemSuperLeaf!: HTMLCanvasElement;
  public itemFeather!: HTMLCanvasElement;
  public itemFemboy!: HTMLCanvasElement;
  public itemKey!: HTMLCanvasElement;
  public itemKeyhole!: HTMLCanvasElement;
  public itemPSwitchBlue!: HTMLCanvasElement;
  public itemPSwitchBluePressed!: HTMLCanvasElement;
  public itemPSwitchCyan!: HTMLCanvasElement;
  public itemPSwitchCyanPressed!: HTMLCanvasElement;
  
  // Castle & Scenery
  public castleBrick!: HTMLCanvasElement;
  public castleCrenel!: HTMLCanvasElement;
  public castleDoor!: HTMLCanvasElement;
  public ghostDoorTop!: HTMLCanvasElement;
  public ghostDoorBottom!: HTMLCanvasElement;
  public castleWindow!: HTMLCanvasElement;
  public flagPoleTop!: HTMLCanvasElement;
  public flagPoleBody!: HTMLCanvasElement;
  public flagTriangle!: HTMLCanvasElement;
  public toodleSprite!: HTMLCanvasElement;
  public toodleHappySprite!: HTMLCanvasElement;
  public princessFemboySprite!: HTMLCanvasElement;
  public princessFemboyHappySprite!: HTMLCanvasElement;

  // Yoshi Mount Sprites (20x20 facing right)
  public yoshiIdle!: HTMLCanvasElement;
  public yoshiWalk!: HTMLCanvasElement;
  public yoshiJump!: HTMLCanvasElement;
  public yoshiTongue!: HTMLCanvasElement;

  private derivedCharacterCache: Map<string, HTMLCanvasElement> = new Map();
  private characterSpriteConfig: {
    palettes: Record<string, Record<string, string>>;
    patterns: Record<string, string[]>;
  } | null = null;

  // Particles & Projectiles
  public fireballFrames: HTMLCanvasElement[] = [];
  public whiteFireballFrames: HTMLCanvasElement[] = [];
  public bowserFireFrames: HTMLCanvasElement[] = [];
  public brickDebris!: HTMLCanvasElement;
  public smokePuff!: HTMLCanvasElement;

  private starmanSpriteCache: WeakMap<HTMLCanvasElement, HTMLCanvasElement[]> = new WeakMap();

  public getStarmanSprite(baseSprite: HTMLCanvasElement, phase: number): HTMLCanvasElement {
    let variants = this.starmanSpriteCache.get(baseSprite);
    if (!variants) {
      // 4 authentic NES palette-shifted variants for Starman invincibility & Fire Flower flash
      const palettes: { primary: [number, number, number]; accent: [number, number, number]; glow: [number, number, number] }[] = [
        // 0: Golden Star
        { primary: [252, 224, 120], accent: [248, 160, 24], glow: [255, 255, 255] },
        // 1: Electric Cyan
        { primary: [88, 248, 248], accent: [32, 128, 248], glow: [255, 255, 255] },
        // 2: Emerald Flash
        { primary: [120, 248, 88], accent: [0, 168, 0], glow: [252, 224, 120] },
        // 3: Hot Crimson / Magenta
        { primary: [255, 92, 184], accent: [216, 40, 0], glow: [255, 232, 240] },
      ];

      const w = baseSprite.width;
      const h = baseSprite.height;
      const baseCtx = baseSprite.getContext('2d');
      const baseData = baseCtx ? baseCtx.getImageData(0, 0, w, h) : null;

      variants = palettes.map(pal => {
        const [canvas, ctx] = createOffscreen(w, h);
        if (!baseData) {
          ctx.drawImage(baseSprite, 0, 0);
          return canvas;
        }
        const out = ctx.createImageData(w, h);
        const src = baseData.data;
        const dst = out.data;
        for (let i = 0; i < src.length; i += 4) {
          const a = src[i + 3];
          if (a === 0) continue;
          const r = src[i];
          const g = src[i + 1];
          const b = src[i + 2];
          const maxC = Math.max(r, g, b);
          const minC = Math.min(r, g, b);
          const lum = r * 0.299 + g * 0.587 + b * 0.114;

          // Keep black outlines / eyes crisp
          if (maxC < 32) {
            dst[i] = r;
            dst[i + 1] = g;
            dst[i + 2] = b;
            dst[i + 3] = a;
          } else if (lum > 205 && maxC - minC < 40) {
            // Bright white highlights
            dst[i] = pal.glow[0];
            dst[i + 1] = pal.glow[1];
            dst[i + 2] = pal.glow[2];
            dst[i + 3] = a;
          } else if (lum > 135) {
            // Skin / light outfit tones
            dst[i] = pal.primary[0];
            dst[i + 1] = pal.primary[1];
            dst[i + 2] = pal.primary[2];
            dst[i + 3] = a;
          } else {
            // Darker shirt / hair / boots
            dst[i] = pal.accent[0];
            dst[i + 1] = pal.accent[1];
            dst[i + 2] = pal.accent[2];
            dst[i + 3] = a;
          }
        }
        ctx.putImageData(out, 0, 0);
        return canvas;
      });

      this.starmanSpriteCache.set(baseSprite, variants);
    }

    const idx = ((phase % variants.length) + variants.length) % variants.length;
    return variants[idx];
  }

  private recoloredMarioCache: WeakMap<HTMLCanvasElement, Map<string, HTMLCanvasElement>> = new WeakMap();

  public getRecoloredMarioSprite(
    baseSprite: HTMLCanvasElement,
    capOverallsRgb: [number, number, number],
    shirtBootsRgb: [number, number, number]
  ): HTMLCanvasElement {
    const key = `${capOverallsRgb.join(',')}|${shirtBootsRgb.join(',')}`;
    let byColor = this.recoloredMarioCache.get(baseSprite);
    if (!byColor) {
      byColor = new Map();
      this.recoloredMarioCache.set(baseSprite, byColor);
    }
    const existing = byColor.get(key);
    if (existing) return existing;

    const w = baseSprite.width;
    const h = baseSprite.height;
    const baseCtx = baseSprite.getContext('2d');
    const baseData = baseCtx ? baseCtx.getImageData(0, 0, w, h) : null;
    if (!baseData) return baseSprite;

    const [canvas, ctx] = createOffscreen(w, h);
    const out = ctx.createImageData(w, h);
    const src = baseData.data;
    const dst = out.data;
    let hasVisiblePixels = false;

    for (let i = 0; i < src.length; i += 4) {
      const a = src[i + 3];
      if (a === 0) continue;
      hasVisiblePixels = true;
      const r = src[i];
      const g = src[i + 1];
      const b = src[i + 2];

      // Replace Mario red (#b83400) -> capOverallsRgb
      if (r >= 150 && g <= 80 && b <= 40) {
        dst[i] = capOverallsRgb[0];
        dst[i + 1] = capOverallsRgb[1];
        dst[i + 2] = capOverallsRgb[2];
        dst[i + 3] = a;
      } else if (r >= 80 && r <= 130 && g >= 45 && g <= 95 && b <= 30) {
        // Replace Mario brown (#6a4600) -> shirtBootsRgb
        dst[i] = shirtBootsRgb[0];
        dst[i + 1] = shirtBootsRgb[1];
        dst[i + 2] = shirtBootsRgb[2];
        dst[i + 3] = a;
      } else {
        dst[i] = r;
        dst[i + 1] = g;
        dst[i + 2] = b;
        dst[i + 3] = a;
      }
    }

    if (!hasVisiblePixels) return baseSprite;
    ctx.putImageData(out, 0, 0);
    byColor.set(key, canvas);
    return canvas;
  }

  private spriteRegistry: Map<string, { category: SpriteCategory; canvas: HTMLCanvasElement }> = new Map();
  private hydrationPromise: Promise<number> | null = null;

  private constructor() {
    this.generateAllSprites();
    this.buildSpriteRegistry();
    if (typeof window !== 'undefined' && typeof Image !== 'undefined') {
      void this.hydrateFromPngAssets();
    }
  }

  public static get(): SpriteAtlas {
    if (!SpriteAtlas.instance) {
      SpriteAtlas.instance = new SpriteAtlas();
    }
    return SpriteAtlas.instance;
  }

  private generateAllSprites() {
    this.generateMarioSprites();
    this.generateEnemies();
    this.generateTiles();
    this.generateItems();
    this.generateCastle();
    this.generateParticles();
  }

  private categorizeSpriteKey(prop: string): SpriteCategory {
    if (prop.startsWith('mario') || prop.startsWith('wazzima')) return 'characters';
    if (prop.startsWith('tile') || prop.startsWith('pipe')) return 'tiles';
    if (prop.startsWith('item')) return 'items';
    if (
      prop.startsWith('castle') ||
      prop.startsWith('ghostDoor') ||
      prop.startsWith('flag') ||
      prop.startsWith('toodle') ||
      prop.startsWith('princess') ||
      prop.startsWith('yoshi')
    ) {
      return 'scenery';
    }
    if (
      prop.startsWith('fireball') ||
      prop.startsWith('whiteFireball') ||
      prop.startsWith('bowserFire') ||
      prop === 'brickDebris' ||
      prop === 'smokePuff'
    ) {
      return 'particles';
    }
    return 'enemies';
  }

  private buildSpriteRegistry() {
    this.spriteRegistry.clear();
    const record = this as unknown as Record<string, unknown>;
    const keys = Object.keys(record).sort();

    for (const prop of keys) {
      const val = record[prop];
      if (val && typeof val === 'object' && 'width' in val && 'height' in val && 'getContext' in val) {
        this.spriteRegistry.set(prop, {
          category: this.categorizeSpriteKey(prop),
          canvas: val as HTMLCanvasElement,
        });
      } else if (Array.isArray(val) && val.length > 0) {
        const first = val[0];
        if (first && typeof first === 'object' && 'width' in first && 'height' in first && 'getContext' in first) {
          const category = this.categorizeSpriteKey(prop);
          val.forEach((item, idx) => {
            if (item && typeof item === 'object' && 'getContext' in item) {
              this.spriteRegistry.set(`${prop}_${idx}`, {
                category,
                canvas: item as HTMLCanvasElement,
              });
            }
          });
        }
      }
    }

    // Derived character sprites: Carrying & Yoshi Rider poses across all characters and power-ups
    const characters: Array<'mario' | 'wazzima'> = ['mario', 'wazzima'];
    const powers: Array<'small' | 'super' | 'fire' | 'tanooki' | 'femboy' | 'cape'> = [
      'small',
      'super',
      'fire',
      'tanooki',
      'femboy',
      'cape',
    ];
    for (const ch of characters) {
      for (const pw of powers) {
        const carryPoses: Array<{ name: string; state: string; frame: number; vx: number }> = [
          { name: 'idle', state: 'idle', frame: 0, vx: 0 },
          { name: 'run1', state: 'walking', frame: 0, vx: 1 },
          { name: 'run2', state: 'walking', frame: 1, vx: 1 },
          { name: 'run3', state: 'walking', frame: 2, vx: 1 },
          { name: 'jump', state: 'jumping', frame: 0, vx: 0 },
          { name: 'skid', state: 'skidding', frame: 0, vx: 0 },
        ];
        if (pw !== 'small') {
          carryPoses.push({ name: 'crouch', state: 'crouching', frame: 0, vx: 0 });
        }
        for (const p of carryPoses) {
          const canvas = this.getDerivedCarryingSprite(ch, pw, p.state, p.frame, p.vx);
          this.spriteRegistry.set(`carry_${ch}_${pw}_${p.name}`, {
            category: 'characters_derived',
            canvas,
          });
        }

        const yoshiPoses: Array<{ name: string; state: string; crouch: boolean }> = [
          { name: 'ride', state: 'idle', crouch: false },
          { name: 'jump', state: 'jumping', crouch: false },
          { name: 'duck', state: 'crouching', crouch: true },
        ];
        for (const yp of yoshiPoses) {
          for (const tongue of [false, true]) {
            const canvas = this.getDerivedYoshiRiderSprite(ch, pw, yp.state, yp.crouch, tongue);
            this.spriteRegistry.set(`yoshi_${ch}_${pw}_${yp.name}_t${tongue ? 1 : 0}`, {
              category: 'characters_derived',
              canvas,
            });
          }
        }
      }
    }
  }

  public getNamedSprites(): Array<{ key: string; category: SpriteCategory; canvas: HTMLCanvasElement }> {
    const out: Array<{ key: string; category: SpriteCategory; canvas: HTMLCanvasElement }> = [];
    for (const [key, entry] of this.spriteRegistry.entries()) {
      out.push({ key, category: entry.category, canvas: entry.canvas });
    }
    return out;
  }

  public getSpriteByKey(key: string): HTMLCanvasElement | null {
    return this.spriteRegistry.get(key)?.canvas ?? null;
  }

  public getSpriteImageUrl(key: string): string | null {
    return getSpriteAssetUrl(key);
  }

  public getSpriteSheetImageUrl(): string | null {
    return getSpriteSheetUrl();
  }

  public getLoadedPngCount(): number {
    return getLoadedSpriteAssetCount();
  }

  public async hydrateFromPngAssets(): Promise<number> {
    if (this.hydrationPromise) return this.hydrationPromise;
    this.hydrationPromise = (async () => {
      if (typeof Image === 'undefined') return 0;
      let loaded = 0;
      const entries = Array.from(this.spriteRegistry.entries());
      await Promise.all(
        entries.map(async ([key, entry]) => {
          const img = await loadSpriteImageElement(key);
          if (!img || !img.naturalWidth || !img.naturalHeight) return;
          const ctx = entry.canvas.getContext('2d');
          if (!ctx) return;
          ctx.imageSmoothingEnabled = false;
          ctx.clearRect(0, 0, entry.canvas.width, entry.canvas.height);
          ctx.drawImage(img, 0, 0, entry.canvas.width, entry.canvas.height);
          loaded++;
        })
      );
      return loaded;
    })();
    return this.hydrationPromise;
  }

  private generateMarioSprites() {
    // NES Mario Color Palette mappings
    const smallMarioPalette = {
      '.': 'transparent',
      'R': NES_COLORS.MARIO_RED,
      'B': NES_COLORS.MARIO_BROWN,
      'S': NES_COLORS.MARIO_SKIN,
    };

    const fireSmallPalette = {
      '.': 'transparent',
      'R': NES_COLORS.FIRE_WHITE,
      'B': NES_COLORS.FIRE_RED,
      'S': NES_COLORS.MARIO_SKIN,
    };

    // Small Mario Idle (16x16)
    const smallIdle = [
      '.....RRRRR......',
      '....RRRRRRRRR...',
      '....BBBSSBS.....',
      '...BBSBSSSBS....',
      '...BBSBBSSBSS...',
      '...BBBSSSSBBBB..',
      '.....SSSSSSS....',
      '....RRRRRRR.....',
      '...RRRRBRRR.....',
      '..RRRRRRBRRR....',
      '..SSRRBBRRRSS...',
      '..SSSRRRRRSSS...',
      '...SSBBBBBSS....',
      '....BBBBBBB.....',
      '...BBB...BBB....',
      '..BBBB...BBBB...',
    ];

    // Small Mario Run 1
    const smallRun1 = [
      '.....RRRRR......',
      '....RRRRRRRRR...',
      '....BBBSSBS.....',
      '...BBSBSSSBS....',
      '...BBSBBSSBSS...',
      '...BBBSSSSBBBB..',
      '.....SSSSSSS....',
      '....RRBRRRR.....',
      '...RRRRBBRRR....',
      '..SSRRBBBRRRSS..',
      '..SSSSBBBRRRSSS.',
      '...SSBBBBBRR....',
      '....BBBBBBBB....',
      '...BBBB..BBBB...',
      '..BBBB....BBBB..',
      '................',
    ];

    // Small Mario Run 2
    const smallRun2 = [
      '.....RRRRR......',
      '....RRRRRRRRR...',
      '....BBBSSBS.....',
      '...BBSBSSSBS....',
      '...BBSBBSSBSS...',
      '...BBBSSSSBBBB..',
      '.....SSSSSSS....',
      '....RRRRRRR.....',
      '...RRRRBRRR.....',
      '..RRRRRRBRRR....',
      '..SSRRBBRRRSS...',
      '..SSSRRRRRSSS...',
      '...SSBBBBBSS....',
      '....BBBBBBB.....',
      '....BBBBB.......',
      '...BBBBBB.......',
    ];

    // Small Mario Run 3
    const smallRun3 = [
      '.....RRRRR......',
      '....RRRRRRRRR...',
      '....BBBSSBS.....',
      '...BBSBSSSBS....',
      '...BBSBBSSBSS...',
      '...BBBSSSSBBBB..',
      '.....SSSSSSS....',
      '....RRBRRRR.....',
      '...RRRRBBRRR....',
      '..SSRRBBBRRRSS..',
      '..SSSSBBBRRRSSS.',
      '...SSBBBBBRR....',
      '....BBBBBBBB....',
      '.....BBBBBBBB...',
      '......BBBBBBB...',
      '................',
    ];

    // Small Mario Jump
    const smallJump = [
      '.....RRRRR......',
      '....RRRRRRRRR...',
      '....BBBSSBS.....',
      '...BBSBSSSBS....',
      '...BBSBBSSBSS...',
      '...BBBSSSSBBBB..',
      '.....SSSSSSS....',
      '..SSRRBRRRRSS...',
      '..SSRRRBBRRRSS..',
      '..SSRRRRRRRRSS..',
      '...SSRRRRRRSS...',
      '....BBBBBBBB....',
      '...BBBBBBBBBB...',
      '..BBBB....BBBB..',
      '..BBB......BBB..',
      '................',
    ];

    // Small Mario Skid
    const smallSkid = [
      '.....RRRRR......',
      '....RRRRRRRRR...',
      '....BBBSSBS.....',
      '...BBSBSSSBS....',
      '...BBSBBSSBSS...',
      '...BBBSSSSBBBB..',
      '.....SSSSSSS....',
      '....RRBRRR......',
      '...RRRRBBR......',
      '..SSRRBBBRSS....',
      '..SSSSBBBRSSS...',
      '...SSBBBBBSS....',
      '....BBBBBBB.....',
      '..BBBB...BBBB...',
      '.BBBB.....BBBB..',
      '................',
    ];

    // Small Mario Slide (clinging to flagpole)
    const smallSlide = [
      '.....RRRRR......',
      '....RRRRRRRRR...',
      '....BBBSSBS.....',
      '...BBSBSSSBS....',
      '...BBSBBSSBSS...',
      '...BBBSSSSBBBB..',
      '.....SSSSSSS....',
      '....RRRRRRRSS...',
      '...RRRRRBRRRS...',
      '...RRRRRBBRRSS..',
      '....BBBBBBBB....',
      '....BBBBBBBB....',
      '...BBBB..BBBB...',
      '...BBBB..BBBB...',
      '....BBB...BBB...',
      '................',
    ];

    // Small Mario Dead (Classic front-facing shocked KO pose)
    const smallDead = [
      '.....RRRRRR.....',
      '....RRRRRRRR....',
      '....BBBBBBBB....',
      '...BBSSBBSSBB...',
      '...BSSBBBBSSB...',
      '...BSSSSSSSSB...',
      '....SSBBBBSS....',
      '..SS.SSSSSS.SS..',
      '.SSSRRRRRRRRSSS.',
      '.SS.RRBRRBRR.SS.',
      '....RRRRRRRR....',
      '....BBBBBBBB....',
      '...BBBBBBBBBB...',
      '...BBBB..BBBB...',
      '..BBBB....BBBB..',
      '..BBB......BBB..',
    ];

    const makeSprite = (pattern: string[], palette: Record<string, string>, w = 16, h = 16) => {
      const [canvas, ctx] = createOffscreen(w, h);
      drawPixelGrid(ctx, pattern, palette);
      return canvas;
    };

    this.marioSmallIdle = makeSprite(smallIdle, smallMarioPalette);
    this.marioSmallRun1 = makeSprite(smallRun1, smallMarioPalette);
    this.marioSmallRun2 = makeSprite(smallRun2, smallMarioPalette);
    this.marioSmallRun3 = makeSprite(smallRun3, smallMarioPalette);
    this.marioSmallJump = makeSprite(smallJump, smallMarioPalette);
    this.marioSmallSkid = makeSprite(smallSkid, smallMarioPalette);
    this.marioSmallSlide = makeSprite(smallSlide, smallMarioPalette);
    this.marioSmallDead = makeSprite(smallDead, smallMarioPalette);

    // WazzimaGiygg ("Mario Verde") Small Sprites
    const wazzimaSmallPalette = {
      '.': 'transparent',
      'R': '#00a800', // Emerald Green Cap & Shirt
      'B': '#0038b8', // Classic Cobalt Navy Overalls
      'S': NES_COLORS.MARIO_SKIN,
    };
    this.wazzimaSmallIdle = makeSprite(smallIdle, wazzimaSmallPalette);
    this.wazzimaSmallRun1 = makeSprite(smallRun1, wazzimaSmallPalette);
    this.wazzimaSmallRun2 = makeSprite(smallRun2, wazzimaSmallPalette);
    this.wazzimaSmallRun3 = makeSprite(smallRun3, wazzimaSmallPalette);
    this.wazzimaSmallJump = makeSprite(smallJump, wazzimaSmallPalette);
    this.wazzimaSmallSkid = makeSprite(smallSkid, wazzimaSmallPalette);
    this.wazzimaSmallSlide = makeSprite(smallSlide, wazzimaSmallPalette);
    this.wazzimaSmallDead = makeSprite(smallDead, wazzimaSmallPalette);

    // Super Mario (16x32)
    const superPalette = {
      '.': 'transparent',
      'R': NES_COLORS.MARIO_RED,
      'B': NES_COLORS.MARIO_BROWN,
      'S': NES_COLORS.MARIO_SKIN,
    };

    const superFirePalette = {
      '.': 'transparent',
      'R': NES_COLORS.FIRE_WHITE,
      'B': NES_COLORS.FIRE_RED,
      'S': NES_COLORS.MARIO_SKIN,
    };

    const superIdle = [
      '.....RRRRR......',
      '....RRRRRRRRR...',
      '....RRRRRRRRR...',
      '....BBBSSBS.....',
      '...BBSBSSSBS....',
      '...BBSBSSSBS....',
      '...BBSBBSSBSS...',
      '...BBBSSSSBBBB..',
      '.....SSSSSSS....',
      '.....SSSSSSS....',
      '....RRRRBRRR....',
      '...RRRRRBRRRR...',
      '..RRRRRRBRRRRR..',
      '..RRRRRRRRRRRR..',
      '..SSRRRRRRRRSS..',
      '..SSSRRRRRRSSS..',
      '..SSSRRRRRRSSS..',
      '...SSBBBBBSS....',
      '...SSBBBBBSS....',
      '....BBBBBBB.....',
      '....BBBBBBB.....',
      '....BBBBBBB.....',
      '...BBBB.BBBB....',
      '...BBBB.BBBB....',
      '...BBBB.BBBB....',
      '..BBBB...BBBB...',
      '..BBBB...BBBB...',
      '..BBBB...BBBB...',
      '..BBBB...BBBB...',
      '..BBBB...BBBB...',
      '.BBBBB...BBBBB..',
      '.BBBBB...BBBBB..',
    ];

    const superRun1 = [
      '.....RRRRR......',
      '....RRRRRRRRR...',
      '....RRRRRRRRR...',
      '....BBBSSBS.....',
      '...BBSBSSSBS....',
      '...BBSBSSSBS....',
      '...BBSBBSSBSS...',
      '...BBBSSSSBBBB..',
      '.....SSSSSSS....',
      '.....SSSSSSS....',
      '....RRBRRRRR....',
      '...RRRRBBRRRR...',
      '..RRRRRBBBRRRR..',
      '..SSRRBBBBRRSS..',
      '..SSSSBBBBRRSS..',
      '...SSSBBBBRSS...',
      '...SSBBBBBBRR...',
      '....BBBBBBBB....',
      '....BBBBBBBB....',
      '...BBBBBBBBBB...',
      '...BBBB..BBBB...',
      '..BBBB....BBBB..',
      '..BBBB....BBBB..',
      '..BBBB.....BBB..',
      '..BBBB.....BBB..',
      '..BBBB.....BBB..',
      '..BBBB.....BBB..',
      '.BBBBB.....BBBB.',
      '.BBBBB.....BBBB.',
      '.BBBBBB...BBBBB.',
      'BBBBB......BBBB.',
      '................',
    ];

    const superRun2 = [
      '.....RRRRR......',
      '....RRRRRRRRR...',
      '....RRRRRRRRR...',
      '....BBBSSBS.....',
      '...BBSBSSSBS....',
      '...BBSBSSSBS....',
      '...BBSBBSSBSS...',
      '...BBBSSSSBBBB..',
      '.....SSSSSSS....',
      '.....SSSSSSS....',
      '....RRRRBRRR....',
      '...RRRRRBRRRR...',
      '..RRRRRRBRRRRR..',
      '..RRRRRRRRRRRR..',
      '..SSRRRRRRRRSS..',
      '..SSSRRRRRRSSS..',
      '..SSSRRRRRRSSS..',
      '...SSBBBBBSS....',
      '....BBBBBBB.....',
      '....BBBBBBB.....',
      '....BBBBBBB.....',
      '....BBBBBBB.....',
      '...BBBBBBB......',
      '...BBBBBBB......',
      '...BBBBBB.......',
      '...BBBBBB.......',
      '..BBBBBBB.......',
      '..BBBBBBB.......',
      '..BBBBBB........',
      '..BBBBBB........',
      '..BBBBBBB.......',
      '................',
    ];

    const superRun3 = [
      '.....RRRRR......',
      '....RRRRRRRRR...',
      '....RRRRRRRRR...',
      '....BBBSSBS.....',
      '...BBSBSSSBS....',
      '...BBSBSSSBS....',
      '...BBSBBSSBSS...',
      '...BBBSSSSBBBB..',
      '.....SSSSSSS....',
      '.....SSSSSSS....',
      '....RRBRRRRR....',
      '...RRRRBBRRRR...',
      '..RRRRRBBBRRRR..',
      '..SSRRBBBBRRSS..',
      '..SSSSBBBBRRSS..',
      '...SSSBBBBRSS...',
      '...SSBBBBBBRR...',
      '....BBBBBBBB....',
      '.....BBBBBBBB...',
      '.....BBBBBBBB...',
      '......BBBBBBB...',
      '......BBBBBBB...',
      '......BBBBBBB...',
      '.......BBBBBB...',
      '.......BBBBBB...',
      '.......BBBBBB...',
      '........BBBBB...',
      '........BBBBB...',
      '.......BBBBBB...',
      '.......BBBBBBB..',
      '........BBBBBB..',
      '................',
    ];

    const superJump = [
      '.....RRRRR......',
      '....RRRRRRRRR...',
      '....RRRRRRRRR...',
      '....BBBSSBS.....',
      '...BBSBSSSBS....',
      '...BBSBSSSBS....',
      '...BBSBBSSBSS...',
      '...BBBSSSSBBBB..',
      '.....SSSSSSS....',
      '..SSRRBRRRRSS...',
      '..SSRRRBBRRRSS..',
      '..SSRRRRRRRRSS..',
      '..SSSRRRRRRSSS..',
      '...SSRRRRRRSS...',
      '....BBBBBBBB....',
      '....BBBBBBBB....',
      '...BBBBBBBBBB...',
      '..BBBBBBBBBBBB..',
      '..BBBB....BBBB..',
      '..BBBB....BBBB..',
      '..BBB......BBB..',
      '..BBB......BBB..',
      '.BBBB......BBBB.',
      '.BBBB......BBBB.',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ];

    const superSkid = [
      '....RRRRR.......',
      '...RRRRRRRRR....',
      '...RRRRRRRRR....',
      '...BBBSSBS......',
      '..BBSBSSSBS.....',
      '..BBSBSSSBS.....',
      '..BBSBBSSBSS....',
      '..BBBSSSSBBBB...',
      '....SSSSSSS.....',
      '....SSSSSSS.....',
      '...RRRRBRRRR....',
      '..RRRRRRBRRRSS..',
      '.SSRRRRRBRRRSSS.',
      '.SSSRRRRBRRRSS..',
      '..SSBBBBBBBB....',
      '...BBBBBBBBBB...',
      '...BBBBBBBBBB...',
      '...BBBBBBBBBB...',
      '....BBBBBBBB....',
      '....BBBBBBBB....',
      '....BBBB.BBBB...',
      '...BBBB...BBBB..',
      '...BBBB...BBBB..',
      '..BBBB.....BBBB.',
      '..BBBB.....BBBB.',
      '..BBBB.....BBBB.',
      '.BBBB.......BBBB',
      '.BBBB.......BBBB',
      '.BBBBB.....BBBBB',
      '.BBBBBB....BBBBB',
      'BBBBBB......BBBB',
      '................',
    ];

    const superSlide = [
      '.....RRRRR......',
      '....RRRRRRRRR...',
      '....RRRRRRRRR...',
      '....BBBSSBS.....',
      '...BBSBSSSBS....',
      '...BBSBSSSBS....',
      '...BBSBBSSBSS...',
      '...BBBSSSSBBBB..',
      '.....SSSSSSS....',
      '.....SSSSSSS....',
      '....RRRRBRRRSS..',
      '...RRRRRBRRRSS..',
      '...RRRRRBRRRSS..',
      '....RRRRRRRRSS..',
      '....RRRRRRRRSS..',
      '.....BBBBBBBSS..',
      '....BBBBBBBB....',
      '....BBBBBBBB....',
      '...BBBBBBBBBB...',
      '...BBBB..BBBB...',
      '...BBBB..BBBB...',
      '..BBBB....BBBB..',
      '..BBBB....BBBB..',
      '...BBB.....BBB..',
      '...BBB.....BBB..',
      '....BBB....BBB..',
      '....BBBB...BBBB.',
      '................',
      '................',
      '................',
      '................',
      '................',
    ];

    const superCrouch = [
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '.....RRRRR......',
      '....RRRRRRRRR...',
      '....RRRRRRRRR...',
      '....BBBSSBS.....',
      '...BBSBSSSBS....',
      '...BBSBBSSBSS...',
      '...BBBSSSSBBBB..',
      '.....SSSSSSS....',
      '....RRRRRRRR....',
      '...RRRRRRRRRR...',
      '..SSRRRRRRRRSS..',
      '..SSSRRRRRRSSS..',
      '...SSBBBBBBSS...',
      '....BBBBBBBB....',
      '...BBBBBBBBBB...',
      '..BBBBBBBBBBBB..',
      '.BBBBBBBBBBBBBB.',
      'BBBBBBBBBBBBBBBB',
      'BBBBBBBBBBBBBBBB',
    ];

    this.marioSuperIdle = makeSprite(superIdle, superPalette, 16, 32);
    this.marioSuperRun1 = makeSprite(superRun1, superPalette, 16, 32);
    this.marioSuperRun2 = makeSprite(superRun2, superPalette, 16, 32);
    this.marioSuperRun3 = makeSprite(superRun3, superPalette, 16, 32);
    this.marioSuperJump = makeSprite(superJump, superPalette, 16, 32);
    this.marioSuperSkid = makeSprite(superSkid, superPalette, 16, 32);
    this.marioSuperCrouch = makeSprite(superCrouch, superPalette, 16, 32);
    this.marioSuperSlide = makeSprite(superSlide, superPalette, 16, 32);

    // Fire Mario uses Fire Palette
    this.marioFireIdle = makeSprite(superIdle, superFirePalette, 16, 32);
    this.marioFireRun1 = makeSprite(superRun1, superFirePalette, 16, 32);
    this.marioFireRun2 = makeSprite(superRun2, superFirePalette, 16, 32);
    this.marioFireRun3 = makeSprite(superRun3, superFirePalette, 16, 32);
    this.marioFireJump = makeSprite(superJump, superFirePalette, 16, 32);
    this.marioFireSkid = makeSprite(superSkid, superFirePalette, 16, 32);
    this.marioFireCrouch = makeSprite(superCrouch, superFirePalette, 16, 32);
    this.marioFireSlide = makeSprite(superSlide, superFirePalette, 16, 32);

    // WazzimaGiygg ("Mario Verde") Super and Fire Sprites
    const wazzimaSuperPalette = {
      '.': 'transparent',
      'R': '#00a800',
      'B': '#0038b8',
      'S': NES_COLORS.MARIO_SKIN,
    };
    const wazzimaFirePalette = {
      '.': 'transparent',
      'R': NES_COLORS.FIRE_WHITE,
      'B': '#00a800',
      'S': NES_COLORS.MARIO_SKIN,
    };
    this.wazzimaSuperIdle = makeSprite(superIdle, wazzimaSuperPalette, 16, 32);
    this.wazzimaSuperRun1 = makeSprite(superRun1, wazzimaSuperPalette, 16, 32);
    this.wazzimaSuperRun2 = makeSprite(superRun2, wazzimaSuperPalette, 16, 32);
    this.wazzimaSuperRun3 = makeSprite(superRun3, wazzimaSuperPalette, 16, 32);
    this.wazzimaSuperJump = makeSprite(superJump, wazzimaSuperPalette, 16, 32);
    this.wazzimaSuperSkid = makeSprite(superSkid, wazzimaSuperPalette, 16, 32);
    this.wazzimaSuperCrouch = makeSprite(superCrouch, wazzimaSuperPalette, 16, 32);
    this.wazzimaSuperSlide = makeSprite(superSlide, wazzimaSuperPalette, 16, 32);

    this.wazzimaFireIdle = makeSprite(superIdle, wazzimaFirePalette, 16, 32);
    this.wazzimaFireRun1 = makeSprite(superRun1, wazzimaFirePalette, 16, 32);
    this.wazzimaFireRun2 = makeSprite(superRun2, wazzimaFirePalette, 16, 32);
    this.wazzimaFireRun3 = makeSprite(superRun3, wazzimaFirePalette, 16, 32);
    this.wazzimaFireJump = makeSprite(superJump, wazzimaFirePalette, 16, 32);
    this.wazzimaFireSkid = makeSprite(superSkid, wazzimaFirePalette, 16, 32);
    this.wazzimaFireCrouch = makeSprite(superCrouch, wazzimaFirePalette, 16, 32);
    this.wazzimaFireSlide = makeSprite(superSlide, wazzimaFirePalette, 16, 32);

    // Femboy Power-up Sprites (Pastel pink & white outfit + cute hair ribbon bow)
    const makeFemboySprite = (
      pattern: string[],
      palette: Record<string, string>,
      opts: boolean | { bowY?: number; stripeY?: number | null } = false
    ) => {
      const canvas = makeSprite(pattern, palette, 16, 32);
      const c = canvas.getContext('2d')!;
      const bowY = typeof opts === 'boolean' ? (opts ? 12 : 0) : (opts.bowY ?? 0);
      const stripeY = typeof opts === 'boolean' ? (opts ? null : 25) : (opts.stripeY === undefined ? 25 : opts.stripeY);
      // Cute pink & white bow on cap
      c.fillStyle = '#ff1f96';
      c.fillRect(3, bowY, 2, 2);
      c.fillRect(7, bowY, 2, 2);
      c.fillStyle = '#ffffff';
      c.fillRect(5, bowY, 2, 2);
      // Striped thigh-high highlight
      if (stripeY !== null) {
        c.fillStyle = '#ff66b8';
        c.fillRect(3, stripeY, 3, 1);
        c.fillRect(9, stripeY, 3, 1);
      }
      return canvas;
    };

    const femboyMarioPalette = {
      '.': 'transparent',
      'R': '#ff66b8', // Pastel hot-pink cap & top
      'B': '#ffd6ee', // Soft blush white-pink skirt & thigh-highs
      'S': NES_COLORS.MARIO_SKIN,
    };

    const femboyWazzimaPalette = {
      '.': 'transparent',
      'R': '#ff74c4', // Pastel pink bow & top
      'B': '#b8ffd6', // Mint pastel skirt & thigh-highs
      'S': NES_COLORS.MARIO_SKIN,
    };

    this.marioFemboyIdle = makeFemboySprite(superIdle, femboyMarioPalette);
    this.marioFemboyRun1 = makeFemboySprite(superRun1, femboyMarioPalette);
    this.marioFemboyRun2 = makeFemboySprite(superRun2, femboyMarioPalette);
    this.marioFemboyRun3 = makeFemboySprite(superRun3, femboyMarioPalette);
    this.marioFemboyJump = makeFemboySprite(superJump, femboyMarioPalette);
    this.marioFemboySkid = makeFemboySprite(superSkid, femboyMarioPalette);
    this.marioFemboyCrouch = makeFemboySprite(superCrouch, femboyMarioPalette, true);
    this.marioFemboySlide = makeFemboySprite(superSlide, femboyMarioPalette);

    this.wazzimaFemboyIdle = makeFemboySprite(superIdle, femboyWazzimaPalette);
    this.wazzimaFemboyRun1 = makeFemboySprite(superRun1, femboyWazzimaPalette);
    this.wazzimaFemboyRun2 = makeFemboySprite(superRun2, femboyWazzimaPalette);
    this.wazzimaFemboyRun3 = makeFemboySprite(superRun3, femboyWazzimaPalette);
    this.wazzimaFemboyJump = makeFemboySprite(superJump, femboyWazzimaPalette);
    this.wazzimaFemboySkid = makeFemboySprite(superSkid, femboyWazzimaPalette);
    this.wazzimaFemboyCrouch = makeFemboySprite(superCrouch, femboyWazzimaPalette, true);
    this.wazzimaFemboySlide = makeFemboySprite(superSlide, femboyWazzimaPalette);

    // Cape Power-Up Sprites (Flowing golden cape behind Mario / WazzimaGiygg)
    const makeCapeSprite = (
      pattern: string[],
      palette: Record<string, string>,
      mode: 'idle' | 'run' | 'jump' | 'glide1' | 'glide2' | 'spin1' | 'spin2' | 'crouch' = 'idle'
    ) => {
      const canvas = makeSprite(pattern, palette, 16, 32);
      const c = canvas.getContext('2d')!;
      const capeGold = '#f8d800';
      const capeHighlight = '#fff8a0';
      const capeShade = '#d87800';
      const capeBorder = '#402000';

      if (mode === 'crouch') {
        c.fillStyle = capeBorder;
        c.fillRect(0, 17, 4, 10);
        c.fillStyle = capeGold;
        c.fillRect(1, 18, 3, 8);
        c.fillStyle = capeShade;
        c.fillRect(1, 23, 3, 3);
        return canvas;
      }

      if (mode === 'spin1' || mode === 'spin2') {
        const spreadY = mode === 'spin1' ? 14 : 16;
        c.fillStyle = capeBorder;
        c.fillRect(0, spreadY - 1, 16, 9);
        c.fillStyle = capeGold;
        c.fillRect(0, spreadY, 16, 7);
        c.fillStyle = capeHighlight;
        c.fillRect(2, spreadY + 1, 12, 2);
        c.fillStyle = capeShade;
        c.fillRect(0, spreadY + 5, 16, 2);
        return canvas;
      }

      if (mode === 'glide1' || mode === 'glide2') {
        const lift = mode === 'glide1' ? -2 : 0;
        c.fillStyle = capeBorder;
        c.fillRect(0, 11 + lift, 6, 13);
        c.fillStyle = capeGold;
        c.fillRect(0, 12 + lift, 5, 11);
        c.fillStyle = capeHighlight;
        c.fillRect(1, 12 + lift, 3, 4);
        c.fillStyle = capeShade;
        c.fillRect(0, 20 + lift, 5, 3);
        return canvas;
      }

      if (mode === 'jump' || mode === 'run') {
        c.fillStyle = capeBorder;
        c.fillRect(0, 13, 5, 13);
        c.fillStyle = capeGold;
        c.fillRect(0, 14, 4, 11);
        c.fillStyle = capeHighlight;
        c.fillRect(1, 15, 2, 4);
        c.fillStyle = capeShade;
        c.fillRect(0, 22, 4, 3);
        return canvas;
      }

      // Idle draped cape
      c.fillStyle = capeBorder;
      c.fillRect(1, 14, 4, 13);
      c.fillStyle = capeGold;
      c.fillRect(2, 15, 3, 11);
      c.fillStyle = capeShade;
      c.fillRect(2, 23, 3, 3);
      return canvas;
    };

    this.marioCapeIdle = makeCapeSprite(superIdle, superPalette, 'idle');
    this.marioCapeRun1 = makeCapeSprite(superRun1, superPalette, 'run');
    this.marioCapeRun2 = makeCapeSprite(superRun2, superPalette, 'run');
    this.marioCapeRun3 = makeCapeSprite(superRun3, superPalette, 'run');
    this.marioCapeJump = makeCapeSprite(superJump, superPalette, 'jump');
    this.marioCapeGlide1 = makeCapeSprite(superJump, superPalette, 'glide1');
    this.marioCapeGlide2 = makeCapeSprite(superJump, superPalette, 'glide2');
    this.marioCapeSpin1 = makeCapeSprite(superRun2, superPalette, 'spin1');
    this.marioCapeSpin2 = makeCapeSprite(superRun3, superPalette, 'spin2');
    this.marioCapeSkid = makeCapeSprite(superSkid, superPalette, 'run');
    this.marioCapeCrouch = makeCapeSprite(superCrouch, superPalette, 'crouch');
    this.marioCapeSlide = makeCapeSprite(superSlide, superPalette, 'idle');

    this.wazzimaCapeIdle = makeCapeSprite(superIdle, wazzimaSuperPalette, 'idle');
    this.wazzimaCapeRun1 = makeCapeSprite(superRun1, wazzimaSuperPalette, 'run');
    this.wazzimaCapeRun2 = makeCapeSprite(superRun2, wazzimaSuperPalette, 'run');
    this.wazzimaCapeRun3 = makeCapeSprite(superRun3, wazzimaSuperPalette, 'run');
    this.wazzimaCapeJump = makeCapeSprite(superJump, wazzimaSuperPalette, 'jump');
    this.wazzimaCapeGlide1 = makeCapeSprite(superJump, wazzimaSuperPalette, 'glide1');
    this.wazzimaCapeGlide2 = makeCapeSprite(superJump, wazzimaSuperPalette, 'glide2');
    this.wazzimaCapeSpin1 = makeCapeSprite(superRun2, wazzimaSuperPalette, 'spin1');
    this.wazzimaCapeSpin2 = makeCapeSprite(superRun3, wazzimaSuperPalette, 'spin2');
    this.wazzimaCapeSkid = makeCapeSprite(superSkid, wazzimaSuperPalette, 'run');
    this.wazzimaCapeCrouch = makeCapeSprite(superCrouch, wazzimaSuperPalette, 'crouch');
    this.wazzimaCapeSlide = makeCapeSprite(superSlide, wazzimaSuperPalette, 'idle');

    // Tanooki Mario Palette
    const tanookiPalette: Record<string, string> = {
      '.': 'transparent',
      'T': '#944400', // Tanooki chestnut brown fur & cap
      'D': '#4c2000', // Dark brown / outline / tail stripes
      'C': '#fcd8a4', // Warm cream belly patch
      'S': NES_COLORS.MARIO_SKIN, // Face & hands
      'B': '#000000', // Eyes / boots
      'W': '#ffffff', // Eye glint / tail highlight
      'E': '#6c3008', // Inner ear shadow
      'R': '#d82800', // Red collar
    };

    const statuePalette: Record<string, string> = {
      '.': 'transparent',
      'T': '#808080',
      'D': '#404040',
      'C': '#b0b0b0',
      'S': '#989898',
      'B': '#202020',
      'W': '#d8d8d8',
      'E': '#585858',
      'R': '#a0a0a0',
    };

    const tanookiIdle = [
      '..EE......EE....',
      '.ETTE....ETTE...',
      '..TTT....TTT....',
      '....TTTTTT......',
      '...TTTTTTTTTT...',
      '...DDBSSBD......',
      '..DDSBSSBSBD....',
      '..DDSBSSBSBD....',
      '..DDSBBSSBSSD...',
      '..DDDSSSSDDDD...',
      '....SSSSSSSS....',
      '....TTTTRTTT....',
      '...TTTTTRTTTT...',
      '..TTCCCCDCCCCT..',
      '..TTCCCCCCCTTT..',
      '..SSTCCCCCCTTS..',
      '..SSSTTTTTTSSS..',
      '...SSTTTTTTSS...',
      '...SSTTTTTTSS...',
      '....TTTTTTTT....',
      '...DTTTTTTTTD...',
      '..DDTTTTTTTTDD..',
      '..DD.TT..TT.DD..',
      '..DD.TT..TT.DD..',
      '..DD.TT..TT.DD..',
      '..DD.TT..TT.DD..',
      '.....TT..TT.....',
      '....BBBB.BBBB...',
      '....BBBB.BBBB...',
      '...BBBBB.BBBBB..',
      '..BBBBBB.BBBBBB.',
      '..BBBBBB.BBBBBB.',
    ];

    const tanookiRun1 = [
      '..EE......EE....',
      '.ETTE....ETTE...',
      '..TTT....TTT....',
      '....TTTTTT......',
      '...TTTTTTTTTT...',
      '...DDBSSBD......',
      '..DDSBSSBSBD....',
      '..DDSBSSBSBD....',
      '..DDSBBSSBSSD...',
      '..DDDSSSSDDDD...',
      '....SSSSSSSS....',
      '....TTRTTTTT....',
      '...TTTRRTTTTT...',
      '..TTTRRRTTTTTT..',
      '..SSTTTTTTTTTS..',
      '..SSSTTTTTTTSS..',
      '...SSTTTTTTSS...',
      '...SSTTTTTTSS...',
      '....TTTTTTTT....',
      '.....TTTTTTTT...',
      '.....TTTTTTTTD..',
      '......TTTTTTTDD.',
      '......TTTTTTTDD.',
      '.......TTTTTT.DD',
      '.......TTTTTT...',
      '........TTTTT...',
      '........TTTTT...',
      '........BBBB....',
      '.......BBBBB....',
      '......BBBBBB....',
      '.....BBBBBBB....',
      '....BBBBBBBB....',
    ];

    const tanookiRun2 = [
      '..EE......EE....',
      '.ETTE....ETTE...',
      '..TTT....TTT....',
      '....TTTTTT......',
      '...TTTTTTTTTT...',
      '...DDBSSBD......',
      '..DDSBSSBSBD....',
      '..DDSBSSBSBD....',
      '..DDSBBSSBSSD...',
      '..DDDSSSSDDDD...',
      '....SSSSSSSS....',
      '....TTTTRTTT....',
      '...TTTTTRTTTT...',
      '..TTCCCCDCCCCT..',
      '..TTCCCCCCCTTT..',
      '..SSTCCCCCCTTS..',
      '..SSSTTTTTTSSS..',
      '...SSTTTTTTSS...',
      '....TTTTTTTT....',
      '....TTTTTTTT....',
      '....TTTTTTTT....',
      '....TTTTTTTT....',
      '...BBBB..TTTD...',
      '...BBBB..TTTDD..',
      '..BBBBB...TTDD..',
      '..BBBBB...TT.DD.',
      '..BBBBB....BBBB.',
      '.BBBBBB...BBBBBB',
      '..........BBBBBB',
      '..........BBBBBB',
      '...........BBBBB',
      '...........BBBBB',
    ];

    const tanookiRun3 = [
      '..EE......EE....',
      '.ETTE....ETTE...',
      '..TTT....TTT....',
      '....TTTTTT......',
      '...TTTTTTTTTT...',
      '...DDBSSBD......',
      '..DDSBSSBSBD....',
      '..DDSBSSBSBD....',
      '..DDSBBSSBSSD...',
      '..DDDSSSSDDDD...',
      '....SSSSSSSS....',
      '....TTRTTTTT....',
      '...TTTRRTTTTT...',
      '..TTTRRRTTTTTT..',
      '..SSTTTTTTTTTS..',
      '..SSSSRRRRTTSS..',
      '...SSSRRRRTSS...',
      '...SSTTTTTTSS...',
      '....TTTTTTTT....',
      '.....TTTTTTTT...',
      '.....TTTTTTTT...',
      '......TTTTTTT...',
      '......TTTTTTT...',
      '.......TTTTTTD..',
      '.......TTTTTTDD.',
      '........TTTTT.DD',
      '........TTTTT...',
      '........BBBB....',
      '.......BBBBB....',
      '......BBBBBB....',
      '.....BBBBBBB....',
      '....BBBBBBBB....',
    ];

    const tanookiJump = [
      '..EE......EE....',
      '.ETTE....ETTE...',
      '..TTT....TTT....',
      '....TTTTTT......',
      '...TTTTTTTTTT...',
      '...DDBSSBD......',
      '..DDSBSSBSBD....',
      '..DDSBSSBSBD....',
      '..DDSBBSSBSSD...',
      '..DDDSSSSDDDD...',
      '....SSSSSSSS....',
      '..SSTTRTTTTTSS..',
      '..SSTTTRRTTTSS..',
      '..SSTTTTTTTTSS..',
      '..SSSTTTTTTSSS..',
      '...SSTTTTTTSS...',
      '....TTTTTTTT....',
      '....TTTTTTTT....',
      '...TTTTTTTTTT...',
      '..TTTTTTTTTTTT..',
      '..TTTT.DD.TTTT..',
      '..TTTT.DD.TTTT..',
      '..TTT..DD..TTT..',
      '..TTT..DD..TTT..',
      '.BBBB..DD..BBBB.',
      '.BBBB..DD..BBBB.',
      '.......DD.......',
      '......DDDD......',
      '.....DCDDCD.....',
      '.....DCDDCD.....',
      '......DDDD......',
      '.......DD.......',
    ];

    const tanookiTailSpin1 = [
      '..EE......EE....',
      '.ETTE....ETTE...',
      '..TTT....TTT....',
      '....TTTTTT......',
      '...TTTTTTTTTT...',
      '...DDBSSBD......',
      '..DDSBSSBSBD....',
      '..DDSBBSSBSSD...',
      '..DDDSSSSDDDD...',
      '....SSSSSSSS....',
      '....TTTTRTTT....',
      '...TTTTTRTTTT...',
      '..TTCCCCDCCCCT..',
      '..TTCCCCCCCTTT..',
      '..SSTCCCCCCTTS..',
      '..SSSTTTTTTSSS..',
      '...SSTTTTTTSS...',
      '...SSTTTTTTSS...',
      '....TTTTTTTT....',
      '...DTTTTTTTTD...',
      '..DDTTTTTTTTDD..',
      '..DD.TT..TT.DD..',
      '..DD.TT..TT.DD..',
      '.....TT..TT.DDD.',
      '....BBBB.BBBDCDD',
      '....BBBB.BBBDCDD',
      '...BBBBB.BBBDDD.',
      '..BBBBBB.BBBB...',
      '..BBBBBB.BBBB...',
      '................',
      '................',
      '................',
    ];

    const tanookiTailSpin2 = [
      '..EE......EE....',
      '.ETTE....ETTE...',
      '..TTT....TTT....',
      '....TTTTTT......',
      '...TTTTTTTTTT...',
      '...TTTTTTTTTT...',
      '..TTTTTTTTTTTT..',
      '..TTTTTTTTTTTT..',
      '..TTTTTTTTTTTT..',
      '..TTTTTTTTTTTT..',
      '....TTTTTTTT....',
      '...TTTTTTTTTT...',
      '..TTTTTTTTTTTT..',
      '..TTTTTTTTTTTT..',
      '..SSTTTTTTTTTS..',
      '..SSSTTTTTTSSS..',
      '...SSTTTTTTSS...',
      '....TTTTTTTT....',
      '....TTDDDDTT....',
      '...TTDDDCDDTT...',
      '..TTTDDDCDDTTT..',
      '..TTTTDDDDTTTT..',
      '..TTTT....TTTT..',
      '..TTTT....TTTT..',
      '..TTTT....TTTT..',
      '..TTTT....TTTT..',
      '....BBBB.BBBB...',
      '....BBBB.BBBB...',
      '...BBBBB.BBBBB..',
      '..BBBBBB.BBBBBB.',
      '..BBBBBB.BBBBBB.',
      '................',
    ];

    const tanookiTailSpin3 = [
      '..EE......EE....',
      '.ETTE....ETTE...',
      '..TTT....TTT....',
      '....TTTTTT......',
      '...TTTTTTTTTT...',
      '...DBSSBDD......',
      '..DBSBSSBSDD....',
      '..DSSBSSBSSD....',
      '..DDDSSSSDDDD...',
      '....SSSSSSSS....',
      '....TTTTRTTT....',
      '...TTTTTRTTTT...',
      '..TTCCCCDCCCCT..',
      '..TTCCCCCCCTTT..',
      '..SSTCCCCCCTTS..',
      '..SSSTTTTTTSSS..',
      '...SSTTTTTTSS...',
      '...SSTTTTTTSS...',
      '....TTTTTTTT....',
      '...DTTTTTTTTD...',
      '..DDTTTTTTTTDD..',
      '..DD.TT..TT.DD..',
      '.DDD.TT..TT.DD..',
      'DDCD.TT..TT.....',
      'DDCD.BBBB.BBBB..',
      '.DDD.BBBB.BBBB..',
      '....BBBBB.BBBBB.',
      '...BBBBBB.BBBBBB',
      '...BBBBBB.BBBBBB',
      '................',
      '................',
      '................',
    ];

    const tanookiFlutter1 = [
      '..EE......EE....',
      '.ETTE....ETTE...',
      '..TTT....TTT....',
      '....TTTTTT......',
      '...TTTTTTTTTT...',
      '...DDBSSBD......',
      '..DDSBSSBSBD....',
      '..DDSBSSBSBD....',
      '..DDSBBSSBSSD...',
      '..DDDSSSSDDDD...',
      '....SSSSSSSS....',
      '..SSTTRTTTTTSS..',
      '..SSTTTRRTTTSS..',
      '..SSTTTTTTTTSS..',
      '..SSSTTTTTTSSS..',
      '...SSTTTTTTSS...',
      '....TTTTTTTT....',
      '....TTTTTTTT....',
      '...TTTTTTTTTT...',
      '..TTTTTTTTTTTT..',
      '..TTTT....TTTT..',
      '..TTTT....TTTT..',
      '..TTT......TTT..',
      '.BBBB......BBBB.',
      '.BBBB......BBBB.',
      '......DDDD......',
      '.....DCDDCD.....',
      '.....DCDDCD.....',
      '......DDDD......',
      '.......DD.......',
      '................',
      '................',
    ];

    const tanookiFlutter2 = [
      '..EE......EE....',
      '.ETTE....ETTE...',
      '..TTT....TTT....',
      '....TTTTTT......',
      '...TTTTTTTTTT...',
      '...DDBSSBD......',
      '..DDSBSSBSBD....',
      '..DDSBSSBSBD....',
      '..DDSBBSSBSSD...',
      '..DDDSSSSDDDD...',
      '....SSSSSSSS....',
      '..SSTTRTTTTTSS..',
      '..SSTTTRRTTTSS..',
      '..SSTTTTTTTTSS..',
      '..SSSTTTTTTSSS..',
      '...SSTTTTTTSS...',
      '....TTTTTTTT....',
      '....TTTTTTTT....',
      '...TTTTTTTTTT...',
      '..TTTTTTTTTTTT..',
      '..TTTT.DD.TTTT..',
      '..TTTTDCDDTTTT..',
      '..TTTDCDD..TTT..',
      '.BBBB.DD...BBBB.',
      '.BBBB......BBBB.',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ];

    const tanookiSkid = [
      '.EE......EE.....',
      'ETTE....ETTE....',
      '.TTT....TTT.....',
      '...TTTTTT.......',
      '..TTTTTTTTTT....',
      '..DDBSSBD.......',
      '.DDSBSSBSBD.....',
      '.DDSBSSBSBD.....',
      '.DDSBBSSBSSD....',
      '.DDDSSSSDDDD....',
      '...SSSSSSSS.....',
      '...TTTTRTTT.....',
      '..TTTTTRTTTTSS..',
      '.TTCCCCDCCCCTSS.',
      '.SSSTTTTTTTTSS..',
      '..SSTTTTTTTT....',
      '..SSTTTTTTTT....',
      '...TTTTTTTT.....',
      '...TTTTTTTT.....',
      '..DTTTTTTTTD....',
      '.DDTTTTTTTTDD...',
      '.DD.TTT.TTT.DD..',
      '....TTT.TTT.....',
      '...TTT...TTT....',
      '...TTT...TTT....',
      '..TTTT...TTTT...',
      '..BBBB...BBBB...',
      '.BBBB.....BBBB..',
      '.BBBBB...BBBBB..',
      'BBBBBB...BBBBBB.',
      'BBBBBB...BBBBBB.',
      '................',
    ];

    const tanookiSlide = [
      '..EE......EE....',
      '.ETTE....ETTE...',
      '..TTT....TTT....',
      '....TTTTTT......',
      '...TTTTTTTTTT...',
      '...DDBSSBD......',
      '..DDSBSSBSBD....',
      '..DDSBSSBSBD....',
      '..DDSBBSSBSSD...',
      '..DDDSSSSDDDD...',
      '....SSSSSSSS....',
      '....TTTTRTTTSS..',
      '...TTTTTRTTTSS..',
      '...TTCCCCDCCSS..',
      '...TTTTTTTTTSS..',
      '....TTTTTTTT....',
      '....TTTTTTTT....',
      '...DTTTTTTTTD...',
      '..DD.TTTTTTT....',
      '..DD.TT..TT.....',
      '....TTT..TTT....',
      '....TTT..TTT....',
      '...BBBB..BBBB...',
      '...BBBB..BBBB...',
      '....BBBB..BBBB..',
      '....BBBB..BBBB..',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ];

    const tanookiCrouch = [
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '..EE......EE....',
      '.ETTE....ETTE...',
      '..TTT....TTT....',
      '....TTTTTT......',
      '...TTTTTTTTTT...',
      '...DDBSSBD......',
      '..DDSBSSBSBD....',
      '..DDSBBSSBSS....',
      '..DDDSSSSDDDD...',
      '....SSSSSSSS....',
      '....TTTTTTTT....',
      '...TTTTTTTTTT...',
      '..SSTTTTTTTTSS..',
      '..SSSTTTTTTSSS..',
      '...SSTTTTTTSS...',
      '....TTTTTTTT....',
      '...TTTTTTTTTT...',
      '..TTTTTTTTTTTT..',
      '.TTTTTTTTTTTTTT.',
      'TTTTTTTTTTTTTTDD',
      'TTTTTTTTTTTTTDD.',
      'BBBBBBBBBBBB.DD.',
      'BBBBBBBBBBBB....',
    ];

    this.marioTanookiIdle = makeSprite(tanookiIdle, tanookiPalette, 16, 32);
    this.marioTanookiRun1 = makeSprite(tanookiRun1, tanookiPalette, 16, 32);
    this.marioTanookiRun2 = makeSprite(tanookiRun2, tanookiPalette, 16, 32);
    this.marioTanookiRun3 = makeSprite(tanookiRun3, tanookiPalette, 16, 32);
    this.marioTanookiJump = makeSprite(tanookiJump, tanookiPalette, 16, 32);
    this.marioTanookiSkid = makeSprite(tanookiSkid, tanookiPalette, 16, 32);
    this.marioTanookiCrouch = makeSprite(tanookiCrouch, tanookiPalette, 16, 32);
    this.marioTanookiSlide = makeSprite(tanookiSlide, tanookiPalette, 16, 32);
    this.marioTanookiTailSpin1 = makeSprite(tanookiTailSpin1, tanookiPalette, 16, 32);
    this.marioTanookiTailSpin2 = makeSprite(tanookiTailSpin2, tanookiPalette, 16, 32);
    this.marioTanookiTailSpin3 = makeSprite(tanookiTailSpin3, tanookiPalette, 16, 32);
    this.marioTanookiTailSpin4 = makeSprite(tanookiTailSpin1, tanookiPalette, 16, 32);
    this.marioTanookiFlutter1 = makeSprite(tanookiFlutter1, tanookiPalette, 16, 32);
    this.marioTanookiFlutter2 = makeSprite(tanookiFlutter2, tanookiPalette, 16, 32);
    this.marioTanookiStatue = makeSprite(tanookiCrouch, statuePalette, 16, 32);

    // WazzimaGiygg ("Mario Verde") Tanooki Sprites
    const wazzimaTanookiPalette: Record<string, string> = {
      '.': 'transparent',
      'T': '#1b7029', // Forest green raccoon fur
      'D': '#0b3d14', // Dark moss green outline/stripes
      'C': '#c8f0b0', // Pale mint belly patch
      'S': NES_COLORS.MARIO_SKIN,
      'B': '#000000',
      'W': '#ffffff',
      'E': '#105018',
      'R': '#00a800',
    };
    this.wazzimaTanookiIdle = makeSprite(tanookiIdle, wazzimaTanookiPalette, 16, 32);
    this.wazzimaTanookiRun1 = makeSprite(tanookiRun1, wazzimaTanookiPalette, 16, 32);
    this.wazzimaTanookiRun2 = makeSprite(tanookiRun2, wazzimaTanookiPalette, 16, 32);
    this.wazzimaTanookiRun3 = makeSprite(tanookiRun3, wazzimaTanookiPalette, 16, 32);
    this.wazzimaTanookiJump = makeSprite(tanookiJump, wazzimaTanookiPalette, 16, 32);
    this.wazzimaTanookiSkid = makeSprite(tanookiSkid, wazzimaTanookiPalette, 16, 32);
    this.wazzimaTanookiCrouch = makeSprite(tanookiCrouch, wazzimaTanookiPalette, 16, 32);
    this.wazzimaTanookiSlide = makeSprite(tanookiSlide, wazzimaTanookiPalette, 16, 32);
    this.wazzimaTanookiTailSpin1 = makeSprite(tanookiTailSpin1, wazzimaTanookiPalette, 16, 32);
    this.wazzimaTanookiTailSpin2 = makeSprite(tanookiTailSpin2, wazzimaTanookiPalette, 16, 32);
    this.wazzimaTanookiTailSpin3 = makeSprite(tanookiTailSpin3, wazzimaTanookiPalette, 16, 32);
    this.wazzimaTanookiTailSpin4 = makeSprite(tanookiTailSpin1, wazzimaTanookiPalette, 16, 32);
    this.wazzimaTanookiFlutter1 = makeSprite(tanookiFlutter1, wazzimaTanookiPalette, 16, 32);
    this.wazzimaTanookiFlutter2 = makeSprite(tanookiFlutter2, wazzimaTanookiPalette, 16, 32);
    this.wazzimaTanookiStatue = makeSprite(tanookiCrouch, statuePalette, 16, 32);

    // Save pattern/palette config for cached Carrying & Yoshi Rider poses
    this.characterSpriteConfig = {
      palettes: {
        'mario:small': smallMarioPalette,
        'wazzima:small': wazzimaSmallPalette,
        'mario:super': superPalette,
        'wazzima:super': wazzimaSuperPalette,
        'mario:fire': superFirePalette,
        'wazzima:fire': wazzimaFirePalette,
        'mario:femboy': femboyMarioPalette,
        'wazzima:femboy': femboyWazzimaPalette,
        'mario:cape': superPalette,
        'wazzima:cape': wazzimaSuperPalette,
        'mario:tanooki': tanookiPalette,
        'wazzima:tanooki': wazzimaTanookiPalette,
      },
      patterns: {
        smallIdle,
        smallRun1,
        smallRun2,
        smallRun3,
        smallJump,
        smallSkid,
        superIdle,
        superRun1,
        superRun2,
        superRun3,
        superJump,
        superSkid,
        superCrouch,
        tanookiIdle,
        tanookiRun1,
        tanookiRun2,
        tanookiRun3,
        tanookiJump,
        tanookiSkid,
        tanookiCrouch,
      },
    };
  }

  private deriveCarryPattern(
    basePattern: string[],
    isSmall: boolean,
    isCrouch: boolean,
    isJump: boolean,
    armChar: 'R' | 'T'
  ): string[] {
    const grid = basePattern.map(row => row.split(''));
    const setPx = (x: number, y: number, ch: string) => {
      if (y >= 0 && y < grid.length && x >= 0 && x < grid[y].length) {
        grid[y][x] = ch;
      }
    };

    if (isSmall) {
      // Remove back-swinging arm and jump-raised hands
      for (let y = 7; y <= 11; y++) {
        for (let x = 0; x <= 3; x++) {
          if (grid[y][x] === 'S') setPx(x, y, '.');
        }
      }
      if (isJump) {
        for (let y = 7; y <= 8; y++) {
          for (let x = 11; x <= 15; x++) {
            if (grid[y][x] === 'S') setPx(x, y, '.');
          }
        }
      }
      // Forward cradling sleeve & hands
      for (let x = 10; x <= 12; x++) setPx(x, 9, 'R');
      setPx(13, 9, 'S');
      setPx(14, 9, 'S');
      for (let x = 10; x <= 12; x++) setPx(x, 10, 'R');
      setPx(13, 10, 'S');
      setPx(14, 10, 'S');
      setPx(15, 10, 'S');
      setPx(11, 11, 'R');
      setPx(12, 11, 'B');
      setPx(13, 11, 'S');
      setPx(14, 11, 'S');
      return grid.map(r => r.join(''));
    }

    if (isCrouch) {
      const armTop = armChar === 'T' ? 20 : 22;
      for (let y = armTop - 1; y <= armTop + 3; y++) {
        for (let x = 0; x <= 2; x++) {
          if (grid[y] && grid[y][x] === 'S') setPx(x, y, '.');
        }
      }
      for (let x = 10; x <= 12; x++) setPx(x, armTop, armChar);
      setPx(13, armTop, 'S');
      setPx(14, armTop, 'S');
      for (let x = 10; x <= 12; x++) setPx(x, armTop + 1, armChar);
      setPx(13, armTop + 1, 'S');
      setPx(14, armTop + 1, 'S');
      setPx(15, armTop + 1, 'S');
      setPx(11, armTop + 2, armChar);
      setPx(12, armTop + 2, armChar);
      setPx(13, armTop + 2, 'S');
      setPx(14, armTop + 2, 'S');
      return grid.map(r => r.join(''));
    }

    // Tall standing / running / jumping / skidding
    if (isJump) {
      if (armChar === 'T') {
        const ref = this.characterSpriteConfig?.patterns.tanookiIdle ?? basePattern;
        for (let y = 11; y <= 16; y++) {
          grid[y] = ref[y].split('');
        }
      } else {
        const ref = this.characterSpriteConfig?.patterns.superIdle ?? basePattern;
        for (let y = 9; y <= 16; y++) {
          grid[y] = ref[y].split('');
        }
      }
    }

    // Clear trailing/back hand so arms focus forward on holding the object
    for (let y = 11; y <= 18; y++) {
      for (let x = 0; x <= 4; x++) {
        if (grid[y][x] === 'S') {
          setPx(x, y, x >= 3 ? armChar : '.');
        }
      }
    }
    // Draw outstretched sleeve + hands cradling item in front
    for (let x = 10; x <= 12; x++) setPx(x, 13, armChar);
    setPx(13, 13, 'S');
    setPx(14, 13, 'S');
    for (let x = 10; x <= 12; x++) setPx(x, 14, armChar);
    setPx(13, 14, 'S');
    setPx(14, 14, 'S');
    setPx(15, 14, 'S');
    for (let x = 10; x <= 12; x++) setPx(x, 15, armChar);
    setPx(13, 15, 'S');
    setPx(14, 15, 'S');
    setPx(15, 15, 'S');
    setPx(11, 16, armChar);
    setPx(12, 16, armChar);
    setPx(13, 16, 'S');
    setPx(14, 16, 'S');

    return grid.map(r => r.join(''));
  }

  private getDerivedCarryingSprite(
    character: 'mario' | 'wazzima',
    power: 'small' | 'super' | 'fire' | 'tanooki' | 'femboy' | 'cape',
    state: string,
    animFrame: number,
    marioVx: number
  ): HTMLCanvasElement {
    const pose =
      state === 'crouching' && power !== 'small'
        ? 'crouch'
        : state === 'jumping' || state === 'falling'
        ? 'jump'
        : state === 'skidding'
        ? 'skid'
        : Math.abs(marioVx) > 0.1 || state === 'castle_walk'
        ? `run${(animFrame % 3) + 1}`
        : 'idle';
    const key = `carry:${character}:${power}:${pose}`;
    const cached = this.derivedCharacterCache.get(key);
    if (cached) return cached;

    const cfg = this.characterSpriteConfig!;
    const palette = cfg.palettes[`${character}:${power}`];
    const isSmall = power === 'small';
    const isTanooki = power === 'tanooki';
    const prefix = isSmall ? 'small' : isTanooki ? 'tanooki' : 'super';
    const patKey =
      pose === 'crouch'
        ? `${prefix}Crouch`
        : pose === 'jump'
        ? `${prefix}Jump`
        : pose === 'skid'
        ? `${prefix}Skid`
        : pose === 'idle'
        ? `${prefix}Idle`
        : `${prefix}Run${pose.slice(3)}`;
    const basePattern = cfg.patterns[patKey] ?? cfg.patterns[`${prefix}Idle`];
    const pattern = this.deriveCarryPattern(
      basePattern,
      isSmall,
      pose === 'crouch',
      pose === 'jump',
      isTanooki ? 'T' : 'R'
    );

    const h = isSmall ? 16 : 32;
    const [canvas, ctx] = createOffscreen(16, h);
    drawPixelGrid(ctx, pattern, palette);

    if (power === 'femboy') {
      const bowY = pose === 'crouch' ? 12 : 0;
      ctx.fillStyle = '#ff1f96';
      ctx.fillRect(3, bowY, 2, 2);
      ctx.fillRect(7, bowY, 2, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(5, bowY, 2, 2);
      if (pose !== 'crouch') {
        ctx.fillStyle = '#ff66b8';
        ctx.fillRect(3, 25, 3, 1);
        ctx.fillRect(9, 25, 3, 1);
      }
    } else if (power === 'cape') {
      const capeGold = '#f8d800';
      const capeHighlight = '#fff8a0';
      const capeShade = '#d87800';
      const capeBorder = '#402000';
      if (pose === 'crouch') {
        ctx.fillStyle = capeBorder;
        ctx.fillRect(0, 21, 4, 10);
        ctx.fillStyle = capeGold;
        ctx.fillRect(1, 22, 3, 8);
        ctx.fillStyle = capeShade;
        ctx.fillRect(1, 27, 3, 3);
      } else {
        const xOff = pose === 'idle' ? 1 : 0;
        ctx.fillStyle = capeBorder;
        ctx.fillRect(xOff, 13, 5, 13);
        ctx.fillStyle = capeGold;
        ctx.fillRect(xOff, 14, 4, 11);
        ctx.fillStyle = capeHighlight;
        ctx.fillRect(xOff + 1, 15, 2, 4);
        ctx.fillStyle = capeShade;
        ctx.fillRect(xOff, 22, 4, 3);
      }
    }

    this.derivedCharacterCache.set(key, canvas);
    return canvas;
  }

  private getDerivedYoshiRiderSprite(
    character: 'mario' | 'wazzima',
    power: 'small' | 'super' | 'fire' | 'tanooki' | 'femboy' | 'cape',
    state: string,
    isCrouchingOnYoshi: boolean,
    yoshiTongue: boolean
  ): HTMLCanvasElement {
    const isDuck = state === 'crouching' || isCrouchingOnYoshi;
    const isJump = !isDuck && (state === 'jumping' || state === 'falling');
    const key = `yoshi:${character}:${power}:${isDuck ? 'duck' : isJump ? 'jump' : 'ride'}:${yoshiTongue ? 1 : 0}`;
    const cached = this.derivedCharacterCache.get(key);
    if (cached) return cached;

    const cfg = this.characterSpriteConfig!;
    const palette = cfg.palettes[`${character}:${power}`];
    const isSmall = power === 'small';
    const isTanooki = power === 'tanooki';

    let pattern: string[];
    if (isSmall) {
      if (isDuck) {
        pattern = [
          '................',
          '................',
          '................',
          '.....RRRRR......',
          '....RRRRRRRRR...',
          '....BBBSSBS.....',
          '...BBSBSSSBS....',
          '...BBSBBSSBSS...',
          '...BBBSSSSBBBB..',
          '....RRRRRRRR....',
          '...RRRRBBBBBSS..',
          '....BBBBBBBBBB..',
          '.....BBBBBBBBB..',
          '.......BBBBBBB..',
          '.......BBBBBB...',
          '................',
        ];
      } else {
        const baseHead = cfg.patterns.smallIdle.slice(0, 7);
        const bodyRows = isJump
          ? [
              '..SSRRRRRRR.....',
              '..SSRRRRRRRR....',
              '...RRRRRRRBRRS..',
              '....RRBBBBBBSS..',
              '....BBBBBBBB....',
              '.....BBBBBBBBB..',
              '.......BBBBBBB..',
              '.......BBBBBB...',
              '................',
            ]
          : [
              '....RRRRRRR.....',
              '...RRRRRRRRR....',
              '...RRRRRRRBRRS..',
              '....RRBBBBBBSS..',
              '....BBBBBBBB....',
              '.....BBBBBBBBB..',
              '.......BBBBBBB..',
              '.......BBBBBB...',
              '................',
            ];
        pattern = [...baseHead, ...bodyRows];
      }
    } else if (isTanooki) {
      if (isDuck) {
        pattern = [
          '................',
          '................',
          '................',
          '................',
          '..EE......EE....',
          '.ETTE....ETTE...',
          '..TTT....TTT....',
          '....TTTTTT......',
          '...TTTTTTTTTT...',
          '...DDBSSBD......',
          '..DDSBSSBSBD....',
          '..DDSBBSSBSS....',
          '..DDDSSSSDDDD...',
          '....SSSSSSSS....',
          '...TTTTTTRTTT...',
          '...TTTTTTRTTSS..',
          '....TTCCCCCCTT..',
          '...DDDDTTTTTTT..',
          '..DDCDTTTTTTTT..',
          '..DDCD.TTTTTTT..',
          '...DDD.BBBBBBB..',
          '.......BBBBBBB..',
          '........BBBBBB..',
          '........BBBBBB..',
          '................',
          '................',
          '................',
          '................',
          '................',
          '................',
          '................',
          '................',
        ];
      } else {
        const baseHead = cfg.patterns.tanookiIdle.slice(0, 11);
        const bodyRows = isJump
          ? [
              '..SSTTTTRTTT....',
              '..SSTTTTTRTTTT..',
              '...TTCCCCDCCSS..',
              '...TTCCCCCCCSS..',
              '....TTTTTTTT....',
              '....TTTTTTTT....',
              '...DDDDTTTTTT...',
              '..DDCDTTTTTTTT..',
              '..DDCD..TTTTTT..',
              '...DDD..BBBBBB..',
              '........BBBBBB..',
              '........BBBBBBB.',
              '........BBBBBB..',
              '................',
              '................',
              '................',
              '................',
              '................',
              '................',
              '................',
              '................',
            ]
          : [
              '....TTTTRTTT....',
              '...TTTTTRTTTT...',
              '...TTCCCCDCCTS..',
              '...TTCCCCCCCSS..',
              '....TTTTTTTTSS..',
              '....TTTTTTTT....',
              '...DDDDTTTTTT...',
              '..DDCDTTTTTTTT..',
              '..DDCD..TTTTTT..',
              '...DDD..BBBBBB..',
              '........BBBBBB..',
              '........BBBBBBB.',
              '........BBBBBB..',
              '................',
              '................',
              '................',
              '................',
              '................',
              '................',
              '................',
              '................',
            ];
        pattern = [...baseHead, ...bodyRows];
      }
    } else {
      // Super, Fire, Femboy, Cape seated on Yoshi
      if (isDuck) {
        pattern = [
          '................',
          '................',
          '................',
          '................',
          '................',
          '.....RRRRR......',
          '....RRRRRRRRR...',
          '....RRRRRRRRR...',
          '....BBBSSBS.....',
          '...BBSBSSSBS....',
          '...BBSBBSSBSS...',
          '...BBBSSSSBBBB..',
          '.....SSSSSSS....',
          '....RRRRRRRR....',
          '...RRRRRRRRRR...',
          '...RRRRRRRRRSS..',
          '....RRBBBBBBSS..',
          '....BBBBBBBBBB..',
          '.....BBBBBBBBB..',
          '......BBBBBBBB..',
          '.......BBBBBBB..',
          '.......BBBBBBB..',
          '........BBBBBB..',
          '........BBBBBB..',
          '................',
          '................',
          '................',
          '................',
          '................',
          '................',
          '................',
          '................',
        ];
      } else {
        const baseHead = cfg.patterns.superIdle.slice(0, 10);
        const bodyRows = isJump
          ? [
              '..SSRRRRBRRR....',
              '..SSRRRRRBRRRR..',
              '...RRRRRRBRRRSS.',
              '....RRRRRRRRRSS.',
              '....BBBBBBBB....',
              '....BBBBBBBB....',
              '....BBBBBBBBB...',
              '....BBBBBBBBBB..',
              '.....BBBBBBBBB..',
              '......BBBBBBBB..',
              '.......BBBBBBB..',
              '.......BBBBBBB..',
              '........BBBBBB..',
              '........BBBBBB..',
              '................',
              '................',
              '................',
              '................',
              '................',
              '................',
              '................',
              '................',
            ]
          : [
              '....RRRRBRRR....',
              '...RRRRRBRRRR...',
              '...RRRRRRBRRRSS.',
              '....RRRRRRRRRSS.',
              '....RRRRRRRR....',
              '....BBBBBBBB....',
              '....BBBBBBBBB...',
              '....BBBBBBBBBB..',
              '.....BBBBBBBBB..',
              '......BBBBBBBB..',
              '.......BBBBBBB..',
              '.......BBBBBBB..',
              '........BBBBBB..',
              '........BBBBBB..',
              '................',
              '................',
              '................',
              '................',
              '................',
              '................',
              '................',
              '................',
            ];
        pattern = [...baseHead, ...bodyRows];
      }
    }

    if (yoshiTongue && !isDuck) {
      pattern = pattern.map((row, idx) => {
        if ((isSmall && idx >= 7 && idx <= 10) || (!isSmall && idx >= 10 && idx <= 16)) {
          return '.' + row.slice(0, 15);
        }
        return row;
      });
    }

    const h = isSmall ? 16 : 32;
    const [canvas, ctx] = createOffscreen(16, h);
    drawPixelGrid(ctx, pattern, palette);

    if (power === 'femboy') {
      const bowY = isDuck ? 5 : 0;
      ctx.fillStyle = '#ff1f96';
      ctx.fillRect(3, bowY, 2, 2);
      ctx.fillRect(7, bowY, 2, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(5, bowY, 2, 2);
      ctx.fillStyle = '#ff66b8';
      ctx.fillRect(6, 20, 4, 1);
    } else if (power === 'cape') {
      const capeGold = '#f8d800';
      const capeHighlight = '#fff8a0';
      const capeShade = '#d87800';
      const capeBorder = '#402000';
      const capeY = isDuck ? 14 : 12;
      ctx.fillStyle = capeBorder;
      ctx.fillRect(0, capeY, 5, 10);
      ctx.fillStyle = capeGold;
      ctx.fillRect(0, capeY + 1, 4, 8);
      ctx.fillStyle = capeHighlight;
      ctx.fillRect(1, capeY + 2, 2, 3);
      ctx.fillStyle = capeShade;
      ctx.fillRect(0, capeY + 7, 4, 2);
    }

    this.derivedCharacterCache.set(key, canvas);
    return canvas;
  }

  private generateEnemies() {
    const goombaPalette = {
      '.': 'transparent',
      'D': NES_COLORS.GOOMBA_DARK,
      'L': NES_COLORS.GOOMBA_LIGHT,
      'F': NES_COLORS.GOOMBA_FOOT,
      'W': NES_COLORS.WHITE,
    };

    const goomba1 = [
      '......DDDD......',
      '.....DDDDDD.....',
      '....DDDDDDDD....',
      '...DDDDDDDDDD...',
      '..LLLLLLLLLLLL..',
      '..LLWLLLLLLWLL..',
      '..LWDDLLLLDWLL..',
      '..LWDDLLLLDWLL..',
      '..LLWLLLLLLWLL..',
      '...LLLLLLLLLL...',
      '....LLLLLLLL....',
      '....LLDDDDLL....',
      '...DDDDDDDDDD...',
      '..FFFFF..FFFFF..',
      '.FFFFF....FFFFF.',
      '..FFF......FFF..',
    ];

    const goomba2 = [
      '......DDDD......',
      '.....DDDDDD.....',
      '....DDDDDDDD....',
      '...DDDDDDDDDD...',
      '..LLLLLLLLLLLL..',
      '..LLWLLLLLLWLL..',
      '..LWDDLLLLDWLL..',
      '..LWDDLLLLDWLL..',
      '..LLWLLLLLLWLL..',
      '...LLLLLLLLLL...',
      '....LLLLLLLL....',
      '....LLDDDDLL....',
      '...DDDDDDDDDD...',
      '.FFFFF....FFFFF.',
      '..FFFFF..FFFFF..',
      '...FFF....FFF...',
    ];

    const goombaFlat = [
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '....DDDDDDDD....',
      '..LLLWLLLLWLLL..',
      '.LLLLWDDDDWLLLL.',
      'DDDDDDDDDDDDDDDD',
      'FFFFFFFFFFFFFFFF',
      '.FFFFFFFFFFFFFF.',
    ];

    const [g1, ctxG1] = createOffscreen(16, 16);
    drawPixelGrid(ctxG1, goomba1, goombaPalette);
    this.goombaWalk1 = g1;

    const [g2, ctxG2] = createOffscreen(16, 16);
    drawPixelGrid(ctxG2, goomba2, goombaPalette);
    this.goombaWalk2 = g2;

    const [gf, ctxGf] = createOffscreen(16, 16);
    drawPixelGrid(ctxGf, goombaFlat, goombaPalette);
    this.goombaSquashed = gf;

    // Koopa Troopa (16x24 / scaled)
    const koopaPalette = {
      '.': 'transparent',
      'G': NES_COLORS.KOOPA_GREEN,
      'L': NES_COLORS.KOOPA_LIGHT_GREEN,
      'B': NES_COLORS.KOOPA_BELLY,
      'D': NES_COLORS.KOOPA_DARK,
      'W': NES_COLORS.WHITE,
      'K': NES_COLORS.BLACK,
      'S': NES_COLORS.MARIO_SKIN,
    };

    const koopa1 = [
      '......GGGG......',
      '.....GGLLGG.....',
      '....GLLLLLLG....',
      '...GLLKWLLLLG...',
      '...GLLKWLLLLG...',
      '...GLLLLLLLLG...',
      '....GLLSSLLG....',
      '.....GSSSG......',
      '....GGGGGGGG....',
      '...GGGGGGGGGG...',
      '..GLLLLLLLLLLG..',
      '..GLLLLLLLLLLG..',
      '..GBBBBBBBBBBG..',
      '..GBBBBBBBBBBG..',
      '...GBBBBBBBBG...',
      '...GGGGGGGGGG...',
      '....G......G....',
      '...SSS....SSS...',
      '..SSSS....SSSS..',
      '..SSSS....SSSS..',
      '................',
      '................',
      '................',
      '................',
    ];

    const koopa2 = [
      '......GGGG......',
      '.....GGLLGG.....',
      '....GLLLLLLG....',
      '...GLLKWLLLLG...',
      '...GLLKWLLLLG...',
      '...GLLLLLLLLG...',
      '....GLLSSLLG....',
      '.....GSSSG......',
      '....GGGGGGGG....',
      '...GGGGGGGGGG...',
      '..GLLLLLLLLLLG..',
      '..GLLLLLLLLLLG..',
      '..GBBBBBBBBBBG..',
      '..GBBBBBBBBBBG..',
      '...GBBBBBBBBG...',
      '...GGGGGGGGGG...',
      '.....G....G.....',
      '....SSS..SSS....',
      '...SSSS..SSSS...',
      '...SSSS..SSSS...',
      '................',
      '................',
      '................',
      '................',
    ];

    const koopaShellPattern = [
      '................',
      '................',
      '................',
      '................',
      '.....GGGGGG.....',
      '...GGLLLLLLGG...',
      '..GLLLLLLLLLLG..',
      '.GLLDGGLLGGDLLG.',
      '.GLLGWWLLWWGLLG.',
      'GBBBBBBBBBBBBBBG',
      'GBBBBBBBBBBBBBBG',
      '.GBBBBBBBBBBBBG.',
      '..GGGGGGGGGGGG..',
      '....GGGGGGGG....',
      '................',
      '................',
    ];

    const [k1, ctxK1] = createOffscreen(16, 24);
    drawPixelGrid(ctxK1, koopa1, koopaPalette);
    this.koopaWalk1 = k1;

    const [k2, ctxK2] = createOffscreen(16, 24);
    drawPixelGrid(ctxK2, koopa2, koopaPalette);
    this.koopaWalk2 = k2;

    const [ks, ctxKs] = createOffscreen(16, 16);
    drawPixelGrid(ctxKs, koopaShellPattern, koopaPalette);
    this.koopaShell = ks;

    // Red Koopa (Fast patrolling Koopa with crimson shell)
    const redKoopaPalette = {
      '.': 'transparent',
      'G': '#b81c00',
      'L': '#fc5838',
      'B': '#fce078',
      'D': '#600800',
      'W': NES_COLORS.WHITE,
      'K': NES_COLORS.BLACK,
      'S': NES_COLORS.MARIO_SKIN,
    };

    const [rk1, ctxRk1] = createOffscreen(16, 24);
    drawPixelGrid(ctxRk1, koopa1, redKoopaPalette);
    this.redKoopaWalk1 = rk1;

    const [rk2, ctxRk2] = createOffscreen(16, 24);
    drawPixelGrid(ctxRk2, koopa2, redKoopaPalette);
    this.redKoopaWalk2 = rk2;

    const [rks, ctxRks] = createOffscreen(16, 16);
    drawPixelGrid(ctxRks, koopaShellPattern, redKoopaPalette);
    this.redKoopaShell = rks;

    // Winged Red Paratroopa (16x24, flapping white wings)
    const paratroopa1Pattern = [
      '......GGGG......',
      '.....GGLLGG.....',
      '....GLLLLLLG....',
      '...GLLKWLLLLG...',
      '...GLLKWLLLLG...',
      '...GLLLLLLLLG.WW',
      '....GLLSSLLG.WWW',
      '.....GSSSG..WWKW',
      '....GGGGGGGGWWWK',
      '...GGGGGGGGGGWWK',
      '..GLLLLLLLLLLGW.',
      '..GLLLLLLLLLLG..',
      '..GBBBBBBBBBBG..',
      '..GBBBBBBBBBBG..',
      '...GBBBBBBBBG...',
      '...GGGGGGGGGG...',
      '....G......G....',
      '...SSS....SSS...',
      '..SSSS....SSSS..',
      '..SSSS....SSSS..',
      '................',
      '................',
      '................',
      '................',
    ];

    const paratroopa2Pattern = [
      '......GGGG......',
      '.....GGLLGG.....',
      '....GLLLLLLG....',
      '...GLLKWLLLLG...',
      '...GLLKWLLLLG...',
      '...GLLLLLLLLG...',
      '....GLLSSLLG....',
      '.....GSSSG......',
      '....GGGGGGGG....',
      '...GGGGGGGGGGWW.',
      '..GLLLLLLLLLLWWW',
      '..GLLLLLLLLLLGWK',
      '..GBBBBBBBBBBGWK',
      '..GBBBBBBBBBBGWW',
      '...GBBBBBBBBG..K',
      '...GGGGGGGGGG...',
      '.....G....G.....',
      '....SSS..SSS....',
      '...SSSS..SSSS...',
      '...SSSS..SSSS...',
      '................',
      '................',
      '................',
      '................',
    ];

    const [pt1, ctxPt1] = createOffscreen(16, 24);
    drawPixelGrid(ctxPt1, paratroopa1Pattern, redKoopaPalette);
    this.paratroopa1 = pt1;

    const [pt2, ctxPt2] = createOffscreen(16, 24);
    drawPixelGrid(ctxPt2, paratroopa2Pattern, redKoopaPalette);
    this.paratroopa2 = pt2;

    // Hammer Brother (16x24 green-helmeted Koopa warrior facing left)
    const hammerBroPalette = {
      '.': 'transparent',
      'K': '#000000',
      'G': '#00a800',
      'L': '#58d838',
      'W': '#ffffff',
      'S': NES_COLORS.MARIO_SKIN,
      'B': '#fce078',
      'M': '#883800',
      'H': '#606878',
    };

    const hammerBroWalk1Pattern = [
      '.....KKKKKK.....',
      '....KGGGGGGK....',
      '...KGGGLLGGGK...',
      '...KGWWWWWWGK...',
      '..KGGWKKWWKKGK..',
      '..KGGSSKKSSKK...',
      '...KSSSSSSSSK...',
      '....KSSSSSSK....',
      '...KKGGGGGGKK...',
      '..KGGLLLLLLGGK..',
      '.KGGLLLLLLLLGGK.',
      '.KGGGBBBBBBBGGK.',
      '..KMMBBBBBBBGGK.',
      '.KHHMBBBBBBBGGK.',
      '.KHHKGGGGGGGGK..',
      '..KKKGGGGGGGK...',
      '....KGG..GGK....',
      '...KSSK..KSSK...',
      '..KSSSK..KSSSK..',
      '..KKKK....KKKK..',
      '................',
      '................',
      '................',
      '................',
    ];

    const hammerBroWalk2Pattern = [
      '.....KKKKKK.....',
      '....KGGGGGGK....',
      '...KGGGLLGGGK...',
      '...KGWWWWWWGK...',
      '..KGGWKKWWKKGK..',
      '..KGGSSKKSSKK...',
      '...KSSSSSSSSK...',
      '....KSSSSSSK....',
      '...KKGGGGGGKK...',
      '..KGGLLLLLLGGK..',
      '.KGGLLLLLLLLGGK.',
      '.KGGGBBBBBBBGGK.',
      '..KGGMBBBBBBBGK.',
      '..KHHMBBBBBBBGK.',
      '..KHHKGGGGGGGK..',
      '...KKKGGGGGGK...',
      '.....KG..GGK....',
      '....KSSKKSSK....',
      '...KSSSKKSSSK...',
      '...KKKK..KKKK...',
      '................',
      '................',
      '................',
      '................',
    ];

    const hammerBroThrowPattern = [
      '..KHHK..........',
      '.KHHMK..........',
      '..KMMKKKKKK.....',
      '...KGGGGGGGGK...',
      '...KGGGLLGGGK...',
      '...KGWWWWWWGK...',
      '..KGGWKKWWKKGK..',
      '..KGGSSKKSSKK...',
      '...KSSSSSSSSK...',
      '..KKSSSSSSSSK...',
      '.KSSKGGGGGGKK...',
      '..KKGGLLLLLLGK..',
      '..KGGLLLLLLLGGK.',
      '..KGGGBBBBBBBGK.',
      '..KGGGBBBBBBBGK.',
      '...KKGGGGGGGGK..',
      '....KGG..GGK....',
      '...KSSK..KSSK...',
      '..KSSSK..KSSSK..',
      '..KKKK....KKKK..',
      '................',
      '................',
      '................',
      '................',
    ];

    const [hb1, ctxHb1] = createOffscreen(16, 24);
    drawPixelGrid(ctxHb1, hammerBroWalk1Pattern, hammerBroPalette);
    this.hammerBroWalk1 = hb1;

    const [hb2, ctxHb2] = createOffscreen(16, 24);
    drawPixelGrid(ctxHb2, hammerBroWalk2Pattern, hammerBroPalette);
    this.hammerBroWalk2 = hb2;

    const [hbT, ctxHbT] = createOffscreen(16, 24);
    drawPixelGrid(ctxHbT, hammerBroThrowPattern, hammerBroPalette);
    this.hammerBroThrow = hbT;

    // Rotating Hammer Projectile (12x12, 4 spin orientations)
    const hammerSpinPatterns: string[][] = [
      [
        '..KKKKKK....',
        '.KHHHHHHK...',
        '.KHWWHHHK...',
        '.KHHHHHHK...',
        '..KKKKKK....',
        '....KMK.....',
        '....KMK.....',
        '....KMK.....',
        '....KMK.....',
        '....KMK.....',
        '....KKK.....',
        '............',
      ],
      [
        '.....KKKK...',
        '....KHHHHK..',
        '....KHWWKHK.',
        '..KKKHHHHHK.',
        '.KMMKKKKKK..',
        'KMMK........',
        'KMK.........',
        '.K..........',
        '............',
        '............',
        '............',
        '............',
      ],
      [
        '............',
        '....KKK.....',
        '....KMK.....',
        '....KMK.....',
        '....KMK.....',
        '....KMK.....',
        '..KKKKKK....',
        '.KHHHHHHK...',
        '.KHHHWWHK...',
        '.KHHHHHHK...',
        '..KKKKKK....',
        '............',
      ],
      [
        '............',
        '............',
        '.........K..',
        '........KMK.',
        '.......KMMK.',
        '..KKKKKKMMK.',
        '.KHHHHHKMK..',
        '.KHWWKHHK...',
        '..KHHHHK....',
        '...KKKK.....',
        '............',
        '............',
      ],
    ];
    this.hammerFrames = hammerSpinPatterns.map(pat => {
      const [cH, ctxH] = createOffscreen(12, 12);
      drawPixelGrid(ctxH, pat, hammerBroPalette);
      return cH;
    });

    // Piranha Plant
    const piranhaPalette = {
      '.': 'transparent',
      'R': NES_COLORS.PIRANHA_RED,
      'W': NES_COLORS.WHITE,
      'G': NES_COLORS.PIRANHA_STEM,
    };

    const piranhaPattern1 = [
      '.....RRRRRR.....',
      '...RRWWWWWWWR...',
      '..RRWWRRRRRWRR..',
      '..RWWRRRRRRRWR..',
      '..RWRRRWWWRRWR..',
      '..RWRRWWWWWRWR..',
      '..RRWWRWWWRWRR..',
      '...RRWWWWWWWR...',
      '.....RRRRRR.....',
      '......GGGG......',
      '....GGGGGGGG....',
      '....GGGGGGGG....',
      '......GGGG......',
      '......GGGG......',
      '......GGGG......',
      '......GGGG......',
    ];

    const piranhaPattern2 = [
      '.....RRRRRR.....',
      '...RRWWWWWWWR...',
      '..RRWWRRRRRWRR..',
      '..RWWRRRRRRRWR..',
      '..RWRRRRRRRRWR..',
      '..RWRRRRRRRRWR..',
      '..RRWWRRRRRWRR..',
      '...RRWWWWWWWR...',
      '.....RRRRRR.....',
      '......GGGG......',
      '....GGGGGGGG....',
      '....GGGGGGGG....',
      '......GGGG......',
      '......GGGG......',
      '......GGGG......',
      '......GGGG......',
    ];

    const [p1, ctxP1] = createOffscreen(16, 16);
    drawPixelGrid(ctxP1, piranhaPattern1, piranhaPalette);
    this.piranha1 = p1;

    const [p2, ctxP2] = createOffscreen(16, 16);
    drawPixelGrid(ctxP2, piranhaPattern2, piranhaPalette);
    this.piranha2 = p2;

    // Blooper (Underwater Squid 16x16)
    const blooperPalette = {
      '.': 'transparent',
      'W': '#ffffff',
      'S': '#c8e0fc',
      'K': '#000000',
      'P': '#fca0c8',
    };

    const blooperPattern1 = [
      '......WWWW......',
      '....WWWWWWWW....',
      '...WWWWWWWWWW...',
      '..WWWWWWWWWWWW..',
      '..WWKKWWWWKKWW..',
      '.WWWKKWWWWKKWWW.',
      '.WWWKWKKKKWKWWW.',
      '.WWWWWWWWWWWWWW.',
      '..WWPPPPPPPPWW..',
      '...WWWWWWWWWW...',
      '..WW.WW..WW.WW..',
      '.WW..WW..WW..WW.',
      '.W...W....W...W.',
      '................',
      '................',
      '................',
    ];

    const blooperPattern2 = [
      '.......WW.......',
      '.....WWWWWW.....',
      '....WWWWWWWW....',
      '...WWWWWWWWWW...',
      '...WWKKWWKKWW...',
      '..WWWKKWWKKWWW..',
      '..WWWSKKKKWSWW..',
      '..WWWWWWWWWWWW..',
      '...WWPPPPPPWW...',
      '....WWWWWWWW....',
      '....WWWWWWWW....',
      '....WW.WW.WW....',
      '....W..WW..W....',
      '.......WW.......',
      '................',
      '................',
    ];

    const [b1, ctxB1] = createOffscreen(16, 16);
    drawPixelGrid(ctxB1, blooperPattern1, blooperPalette);
    this.blooper1 = b1;

    const [b2, ctxB2] = createOffscreen(16, 16);
    drawPixelGrid(ctxB2, blooperPattern2, blooperPalette);
    this.blooper2 = b2;

    // Cheep-Cheep (Underwater Fish 16x16 facing left)
    const cheepPalette = {
      '.': 'transparent',
      'R': '#e82800',
      'O': '#fc7438',
      'Y': '#fce078',
      'W': '#ffffff',
      'K': '#000000',
    };

    const cheepPattern1 = [
      '......RRRR......',
      '....RRRRRRRR....',
      '...RROOOOOORR...',
      '..RWWKRRRRRRYR..',
      '.RWWWKRRRRYYYYR.',
      '.RWWKKRRRRYYRRR.',
      'KRRRRRRRRYYRRRRR',
      'KRRRRRRRYYYRRRRR',
      '.RRRRROOYYRRRROR',
      '.RWWWWWWWWWRROOR',
      '..WWWWWWWWWW.RRR',
      '...WWWWWWWW....R',
      '....YYYYYY......',
      '.....YYYY.......',
      '................',
      '................',
    ];

    const cheepPattern2 = [
      '......RRRR......',
      '....RRRRRRRR....',
      '...RROOOOOORR...',
      '..RWWKRRRRRRRR..',
      '.RWWWKRRRRRRRRYR',
      '.RWWKKRRRRRRYYYY',
      'KRRRRRRRRRRRRRRR',
      'KRRRRRRRYRRRRRRR',
      '.RRRRROOYYRRRRO.',
      '.RWWWWWWYYYRROR.',
      '..WWWWWWYYWW.RR.',
      '...WWWWWWWW.....',
      '....YYYYYY......',
      '................',
      '................',
      '................',
    ];

    const [cc1, ctxCc1] = createOffscreen(16, 16);
    drawPixelGrid(ctxCc1, cheepPattern1, cheepPalette);
    this.cheepCheep1 = cc1;

    const [cc2, ctxCc2] = createOffscreen(16, 16);
    drawPixelGrid(ctxCc2, cheepPattern2, cheepPalette);
    this.cheepCheep2 = cc2;

    // Fast Turbo Cheep-Cheep (Golden/Magenta darting fish 16x16)
    const fastCheepPalette = {
      '.': 'transparent',
      'R': '#d81888',
      'O': '#fc74b4',
      'Y': '#fce030',
      'W': '#ffffff',
      'K': '#000000',
    };

    const [fc1, ctxFc1] = createOffscreen(16, 16);
    drawPixelGrid(ctxFc1, cheepPattern1, fastCheepPalette);
    this.fastCheep1 = fc1;

    const [fc2, ctxFc2] = createOffscreen(16, 16);
    drawPixelGrid(ctxFc2, cheepPattern2, fastCheepPalette);
    this.fastCheep2 = fc2;

    // Bullet Bill (16x16 facing left)
    const bulletPalette = {
      '.': 'transparent',
      'K': '#101018',
      'G': '#404858',
      'S': '#a8b0c0',
      'W': '#ffffff',
    };

    const bulletPattern = [
      '................',
      '.....KKKKKKKKKK.',
      '...KKSSSSSSSSKK.',
      '..KKGGGGGGGGGGKK',
      '.KKWWKKKKKKKKKKK',
      '.KWWWSKKKKKKKKGG',
      'KKWWKKKKKKKKKKGG',
      'KKKKKKKKKKKKKKGG',
      'KKKKWWKKKKKKKKGG',
      'KKKWWWWKKKKKKKGG',
      'KKKKWWKKKKKKKKKK',
      '.KKKKKKKKKKKKKKK',
      '.KKGGGGGGGGGGGKK',
      '..KKKKKKKKKKKKK.',
      '....KKKKKKKKKK..',
      '................',
    ];

    const [bb, ctxBb] = createOffscreen(16, 16);
    drawPixelGrid(ctxBb, bulletPattern, bulletPalette);
    this.bulletBill = bb;

    // Bowser (Castle Boss 24x24 facing left)
    const bowserPalette = {
      '.': 'transparent',
      'K': '#000000',
      'G': '#00a800',
      'L': '#80d010',
      'R': '#d82800',
      'O': '#fc9838',
      'Y': '#fce078',
      'W': '#ffffff',
    };

    const bowserPattern1 = [
      '.....KK.................',
      '....KWWK...KK...........',
      '...KWWWK..KRRK..........',
      '..KGGGGKKKRRRK..........',
      '.KGGGLLLLGGGGKKK........',
      '.KGGKWWKGGGGKWWK........',
      'KGGGKWKKGGGGGKWK.KK.....',
      'KGGGGGGGGGGGGGGKKWWK....',
      'KYYYGGGGGGGGGGGKWWWK....',
      'KWWKYGGGGGGGGGGKGGGK....',
      '.KK.KRRRRRRGGGGKGGGK.KK.',
      '...KYYYYYYKGGGGGGGGKKWWK',
      '..KYYYYYYYKGGGGGGGGKWWWK',
      '..KYYYYYYYKGGGGGGGGKGGGK',
      '..KYYYYYYKGGGGGGGGGGKGGK',
      '...KYYYYKGGGGGGGGGGKWWWK',
      '....KYYYKGGGGGGGGGGKGGGK',
      '....KGGGGGGGGGGGGGGKGGK.',
      '....KGGGGGGKKGGGGGGKK...',
      '...KGGGGGGK..KGGGGGK....',
      '...KGGGGGKK..KGGGGGKK...',
      '..KWWKWWKK....KWWKWWKK..',
      '..KKKKKKK.....KKKKKKKK..',
      '........................',
    ];

    const bowserPattern2 = [
      '.....KK.................',
      '....KWWK...KK...........',
      '...KWWWK..KRRK..........',
      '..KGGGGKKKRRRK..........',
      '.KGGGLLLLGGGGKKK........',
      '.KGGKWWKGGGGKWWK........',
      'KGGGKWKKGGGGGKWK.KK.....',
      'KGGGGGGGGGGGGGGKKWWK....',
      'KYYYGGGGGGGGGGGKWWWK....',
      'KWWKKGGGGGGGGGGKGGGK....',
      'KOOOKRRRRRRGGGGKGGGK.KK.',
      'KWWKYGGGGGGGGGGGGGGKKWWK',
      '.KKKYYYYYYKGGGGGGGGKWWWK',
      '..KYYYYYYYKGGGGGGGGKGGGK',
      '..KYYYYYYKGGGGGGGGGGKGGK',
      '...KYYYYKGGGGGGGGGGKWWWK',
      '....KYYYKGGGGGGGGGGKGGGK',
      '....KGGGGGGGGGGGGGGKGGK.',
      '....KGGGGGGKKGGGGGGKK...',
      '....KGGGGGK..KGGGGGGK...',
      '....KGGGGKK..KGGGGGGKK..',
      '...KWWKWWKK...KWWKWWKK..',
      '...KKKKKKK....KKKKKKKK..',
      '........................',
    ];

    const [bw1, ctxBw1] = createOffscreen(24, 24);
    drawPixelGrid(ctxBw1, bowserPattern1, bowserPalette);
    this.bowser1 = bw1;

    const [bw2, ctxBw2] = createOffscreen(24, 24);
    drawPixelGrid(ctxBw2, bowserPattern2, bowserPalette);
    this.bowser2 = bw2;

    // Lava Bubble / Podoboo (16x16)
    const bubblePalette = {
      '.': 'transparent',
      'R': '#d82800',
      'O': '#fc7438',
      'Y': '#fce078',
      'W': '#ffffff',
    };
    const bubblePattern1 = [
      '.......RR.......',
      '......RRRR......',
      '.....ROOOOR.....',
      '....ROYYYYOR....',
      '...ROYYWWYYOR...',
      '...ROYWWWWYOR...',
      '..ROYYWWWWYYOR..',
      '..ROYYYYYYYYOR..',
      '..ROOOYYYYOOOR..',
      '...RROOOOOORR...',
      '...R.RROORR.R...',
      '.....R.RR.R.....',
      '....R..RR..R....',
      '.......R........',
      '................',
      '................',
    ];
    const bubblePattern2 = [
      '.......RR.......',
      '......ROOR......',
      '.....ROYYOR.....',
      '....ROYYYYOR....',
      '....ROYWWYOR....',
      '...ROYWWWWYOR...',
      '...ROYYYYYYOR...',
      '...ROOYYYYOOR...',
      '....RROOOORR....',
      '....R.RRRR.R....',
      '......RRRR......',
      '.....R.RR.R.....',
      '.......RR.......',
      '................',
      '................',
      '................',
    ];
    const [lb1, ctxLb1] = createOffscreen(16, 16);
    drawPixelGrid(ctxLb1, bubblePattern1, bubblePalette);
    this.lavaBubble1 = lb1;

    const [lb2, ctxLb2] = createOffscreen(16, 16);
    drawPixelGrid(ctxLb2, bubblePattern2, bubblePalette);
    this.lavaBubble2 = lb2;

    // Boo (Ghost House Phantom 16x16 facing left)
    const booPalette = {
      '.': 'transparent',
      'K': '#180c28',
      'W': '#ffffff',
      'S': '#c8d0ec',
      'P': '#f888b8',
      'R': '#d82058',
    };
    const booChasePattern = [
      '.....KKKKKK.....',
      '...KKWWWWWWKK...',
      '..KWWWWWWWWWWK..',
      '.KWWWKKWWKKWWWK.',
      '.KWWWSKWWKSWWWK.',
      'KWWWWKKWWKKWWWWK',
      'KWWWWWWWWWWWWWWK',
      'KWWKRRRRRRRRKWWK',
      'KKWRKWWRRRWKRRWK',
      'KWWKRRRRRRRRKWWK',
      'KWWWSKWWWWKSWWWK',
      '.KWWWSKKKKWWWWK.',
      '.KWWSSWWWWSSWWK.',
      '..KSSWWWWWWSSK..',
      '...KKSSSSSSKK...',
      '.....KKKKKK.....',
    ];
    const booShyPattern = [
      '.....KKKKKK.....',
      '...KKWWWWWWKK...',
      '..KWWWWWWWWWWK..',
      '.KWWWWWWWWWWWWK.',
      '.KWWKKKKKKKKWWK.',
      'KWWKWWWWWWWWKWWK',
      'KWWKWKKKKKKWKWWK',
      'KPPKWWKWWKWWKPPK',
      'KPPKWWKWWKWWKPPK',
      'KWWKKKKKKKKKKWWK',
      'KWWWWWWWWWWWWWWK',
      '.KWWWWWWWWWWWWK.',
      '.KWWSSWWWWSSWWK.',
      '..KSSWWWWWWSSK..',
      '...KKSSSSSSKK...',
      '.....KKKKKK.....',
    ];
    const [bChase, ctxBChase] = createOffscreen(16, 16);
    drawPixelGrid(ctxBChase, booChasePattern, booPalette);
    this.booChase = bChase;

    const [bShy, ctxBShy] = createOffscreen(16, 16);
    drawPixelGrid(ctxBShy, booShyPattern, booPalette);
    this.booShy = bShy;

    // Dry Bones (Skeletal Koopa 16x24 facing left)
    const dryBonesPalette = {
      '.': 'transparent',
      'K': '#141024',
      'W': '#fcfcfc',
      'S': '#b8c0d8',
      'G': '#687090',
      'R': '#e83838',
    };
    const dryBonesWalkPattern1 = [
      '....KKKKKK......',
      '...KWWWWWWKK....',
      '..KWWWWWWWWWK...',
      '.KWWKKWWWWWWK...',
      '.KWKRKWWWWWWWK..',
      '.KWWKKWWWSWWWK..',
      '.KWWWWWWSSSWK...',
      '..KWWWWWWWWK....',
      '..KKWKKKKWWK....',
      '...KKSSSSWWKK...',
      '..KKWWWWWWWWKK..',
      '.KWWSSKWWKSSWWK.',
      '.KWWWSKKKKWWWWK.',
      'KWWSSWWWWWWSSWWK',
      'KWWKWWWWWWWWKWWK',
      '.KKKSSWWWWSSKKK.',
      '..KWWWWWWWWWKK..',
      '..KKSSGGGGSSK...',
      '...KKKKKKWWKK...',
      '...KWWK..KWWK...',
      '..KWWWK..KWWK...',
      '..KKKKK..KWWWK..',
      '.........KKKKK..',
      '................',
    ];
    const dryBonesWalkPattern2 = [
      '....KKKKKK......',
      '...KWWWWWWKK....',
      '..KWWWWWWWWWK...',
      '.KWWKKWWWWWWK...',
      '.KWKRKWWWWWWWK..',
      '.KWWKKWWWSWWWK..',
      '.KWWWWWWSSSWK...',
      '..KWWWWWWWWK....',
      '..KKWKKKKWWK....',
      '...KKSSSSWWKK...',
      '..KKWWWWWWWWKK..',
      '.KWWSSKWWKSSWWK.',
      '.KWWWSKKKKWWWWK.',
      'KWWSSWWWWWWSSWWK',
      'KWWKWWWWWWWWKWWK',
      '.KKKSSWWWWSSKKK.',
      '..KWWWWWWWWWKK..',
      '..KKSSGGGGSSK...',
      '...KKKKWWKKKK...',
      '....KWWKKWWK....',
      '....KWWKKWWWK...',
      '....KKKK.KKKK...',
      '................',
      '................',
    ];
    const dryBonesCrumbledPattern = [
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '......KKKKK.....',
      '.....KWWWWWK....',
      '....KWWKKWWWK...',
      '.KK.KWKRKWWWK...',
      'KWWKKWWKKWWK.KK.',
      'KWWWWSSSSWWKKWWK',
      '.KKKKKKKKWWKWWWK',
      '..KWWWWWWWWSSWK.',
      '.KWWSSSSSSKKKK..',
      '.KKKKKKKKKK.....',
    ];

    const [db1, ctxDb1] = createOffscreen(16, 24);
    drawPixelGrid(ctxDb1, dryBonesWalkPattern1, dryBonesPalette);
    this.dryBonesWalk1 = db1;

    const [db2, ctxDb2] = createOffscreen(16, 24);
    drawPixelGrid(ctxDb2, dryBonesWalkPattern2, dryBonesPalette);
    this.dryBonesWalk2 = db2;

    const [dbC, ctxDbC] = createOffscreen(16, 16);
    drawPixelGrid(ctxDbC, dryBonesCrumbledPattern, dryBonesPalette);
    this.dryBonesCrumbled = dbC;

    // Spiny (SMW Spike Shell 16x16 facing left)
    const spinyPalette = {
      '.': 'transparent',
      'K': '#180808',
      'R': '#d82800',
      'O': '#f86820',
      'W': '#fcfcfc',
      'Y': '#fce078',
    };
    const spinyPattern1 = [
      '.......KK.......',
      '..KK..KWWK..KK..',
      '.KWWK.KWWK.KWWK.',
      '..KWWKRRRRKWWK..',
      '..KRRRRRRRRRRK..',
      'KKROORROORROORKK',
      'KWWROORRRROORWWK',
      'KRRRRRRRRRRRRRRK',
      'KRRRRYYYYYYRRRRK',
      'KKRRYYKYYKYYRRKK',
      '.KYYYYYYYYYYYYK.',
      '..KKKKYYYYKKKK..',
      '..KYYK....KYYK..',
      '.KYYYK....KYYYK.',
      '.KKKKK....KKKKK.',
      '................',
    ];
    const spinyPattern2 = [
      '......KK........',
      '...KKKWWK...KK..',
      '..KWWKWWK..KWWK.',
      '..KWWKRRRRKWWK..',
      '..KRRRRRRRRRRK..',
      'KKROORROORROORKK',
      'KWWROORRRROORWWK',
      'KRRRRRRRRRRRRRRK',
      'KRRRRYYYYYYRRRRK',
      'KKRRYYKYYKYYRRKK',
      '.KYYYYYYYYYYYYK.',
      '..KKKKYYYYKKKK..',
      '...KYYK..KYYK...',
      '...KYYYK.KYYYK..',
      '...KKKKK.KKKKK..',
      '................',
    ];
    const [sp1, ctxSp1] = createOffscreen(16, 16);
    drawPixelGrid(ctxSp1, spinyPattern1, spinyPalette);
    this.spiny1 = sp1;
    const [sp2, ctxSp2] = createOffscreen(16, 16);
    drawPixelGrid(ctxSp2, spinyPattern2, spinyPalette);
    this.spiny2 = sp2;

    // Buzzy Beetle (Fire-proof blue/slate armored beetle 16x16 facing left)
    const buzzyPalette = {
      '.': 'transparent',
      'K': '#101424',
      'B': '#1c4898',
      'L': '#4888e8',
      'W': '#fcfcfc',
      'Y': '#f8d888',
    };
    const buzzyPattern1 = [
      '....KKKKKKKK....',
      '..KKLLLLLLLLKK..',
      '.KLLBBBBBBBBLLK.',
      '.KLBBBBLLBBBBLK.',
      'KBBBBBBBBBBBBBBK',
      'KBBBBBBBBBBBBBBK',
      'KBBKKKKKKKKKKBBK',
      'KWWWKBBBBBBKWWWK',
      'KWKWKYYYYYYKWKWK',
      'KKKKYYYYYYYYKKKK',
      '.KYYYYYYYYYYYYK.',
      '..KKKKKKKKKKKK..',
      '..KYYK....KYYK..',
      '.KYYYK....KYYYK.',
      '.KKKKK....KKKKK.',
      '................',
    ];
    const buzzyPattern2 = [
      '....KKKKKKKK....',
      '..KKLLLLLLLLKK..',
      '.KLLBBBBBBBBLLK.',
      '.KLBBBBLLBBBBLK.',
      'KBBBBBBBBBBBBBBK',
      'KBBBBBBBBBBBBBBK',
      'KBBKKKKKKKKKKBBK',
      'KWWWKBBBBBBKWWWK',
      'KWKWKYYYYYYKWKWK',
      'KKKKYYYYYYYYKKKK',
      '.KYYYYYYYYYYYYK.',
      '..KKKKKKKKKKKK..',
      '...KYYK..KYYK...',
      '...KYYYK.KYYYK..',
      '...KKKKK.KKKKK..',
      '................',
    ];
    const buzzyShellPattern = [
      '................',
      '....KKKKKKKK....',
      '..KKLLLLLLLLKK..',
      '.KLLBBBBBBBBLLK.',
      '.KBBBBBBBBBBBBK.',
      'KBBLLLBBBBLLLBBK',
      'KBBBBBBBBBBBBBBK',
      'KBBKKKKKKKKKKBBK',
      'KKYYYYYYYYYYYYKK',
      'KYYYYWWYYWWYYYYK',
      'KYYYYYYYYYYYYYYK',
      '.KKYYYYYYYYYYKK.',
      '..KKKKKKKKKKKK..',
      '................',
      '................',
      '................',
    ];
    const [bz1, ctxBz1] = createOffscreen(16, 16);
    drawPixelGrid(ctxBz1, buzzyPattern1, buzzyPalette);
    this.buzzyBeetle1 = bz1;
    const [bz2, ctxBz2] = createOffscreen(16, 16);
    drawPixelGrid(ctxBz2, buzzyPattern2, buzzyPalette);
    this.buzzyBeetle2 = bz2;
    const [bzS, ctxBzS] = createOffscreen(16, 16);
    drawPixelGrid(ctxBzS, buzzyShellPattern, buzzyPalette);
    this.buzzyShell = bzS;

    // Monty Mole (SMW Earth Chaser 16x16 facing left)
    const molePalette = {
      '.': 'transparent',
      'K': '#201008',
      'B': '#985828',
      'L': '#d88848',
      'T': '#fce0a8',
      'W': '#fcfcfc',
      'P': '#f87878',
    };
    const molePattern1 = [
      '....KKKKKK......',
      '...KBBBBBBKK....',
      '..KBBLLLLBBBK...',
      '.KBBTTTKTTTTBK..',
      '.KBTTKWKTTTTBK..',
      'KPPTTTTTTTTTTBK.',
      'KPPKTTTTTTTTTBK.',
      '.KKBBBBBBBBBBBK.',
      '..KBBBBTTTTBBBK.',
      '..KBBBTTTTTTBBK.',
      '.KWWKBTTTTTTBWK.',
      '.KWKBBBBBBBBKWK.',
      '..KKBBBBBBBBKK..',
      '..KWWK....KWWK..',
      '.KKKKK....KKKKK.',
      '................',
    ];
    const molePattern2 = [
      '....KKKKKK......',
      '...KBBBBBBKK....',
      '..KBBLLLLBBBK...',
      '.KBBTTTKTTTTBK..',
      '.KBTTKWKTTTTBK..',
      'KPPTTTTTTTTTTBK.',
      'KPPKTTTTTTTTTBK.',
      '.KKBBBBBBBBBBBK.',
      '..KBBBBTTTTBBBK.',
      '..KBBBTTTTTTBBK.',
      '..KWWBTTTTTTWK..',
      '..KKBBBBBBBBKK..',
      '...KBBBBBBBBK...',
      '...KWWK..KWWK...',
      '...KKKKK.KKKKK..',
      '................',
    ];
    const [mm1, ctxMm1] = createOffscreen(16, 16);
    drawPixelGrid(ctxMm1, molePattern1, molePalette);
    this.montyMole1 = mm1;
    const [mm2, ctxMm2] = createOffscreen(16, 16);
    drawPixelGrid(ctxMm2, molePattern2, molePalette);
    this.montyMole2 = mm2;

    // Chargin' Chuck (SMW Football Brute 18x24 facing left)
    const chuckPalette = {
      '.': 'transparent',
      'K': '#141018',
      'G': '#188838',
      'L': '#48d068',
      'W': '#fcfcfc',
      'Y': '#fce060',
      'S': '#f8b878',
      'B': '#482818',
    };
    const chuckPattern1 = [
      '.....KKKKKKKK.....',
      '...KKLLLLLLLLKK...',
      '..KLLGGGGGGGGLLK..',
      '..KGGGGGGGGGGGGK..',
      '.KGGWWWWWWWWWWGGK.',
      '.KGGWKKSSWWKKWGGK.',
      '.KGGWKSSSSSSKWGGK.',
      '..KKKSSSSSSSSKKK..',
      '..KYYYYGGGGYYYYK..',
      '.KYYYYYYGGYYYYYYK.',
      'KYYWWYYYYYYYYWWYYK',
      'KYYWWYGGGGGGYWWYYK',
      'KYYYYGGGGGGGGYYYYK',
      '.KKKKGGGGGGGGKKKK.',
      '..KGGGGGGGGGGGGK..',
      '..KGGGGYYYYGGGGK..',
      '..KGGGGGGGGGGGGK..',
      '...KGGGKKKKGGGK...',
      '...KWWK....KWWK...',
      '..KWWWK....KWWWK..',
      '..KBBBK....KBBBK..',
      '.KBBBBK....KBBBBK.',
      '.KKKKKK....KKKKKK.',
      '..................',
    ];
    const chuckPattern2 = [
      '.....KKKKKKKK.....',
      '...KKLLLLLLLLKK...',
      '..KLLGGGGGGGGLLK..',
      '..KGGGGGGGGGGGGK..',
      '.KGGWWWWWWWWWWGGK.',
      '.KGGWKKSSWWKKWGGK.',
      '.KGGWKSSSSSSKWGGK.',
      '..KKKSSSSSSSSKKK..',
      '..KYYYYGGGGYYYYK..',
      '.KYYYYYYGGYYYYYYK.',
      'KYYWWYYYYYYYYWWYYK',
      'KYYWWYGGGGGGYWWYYK',
      'KYYYYGGGGGGGGYYYYK',
      '.KKKKGGGGGGGGKKKK.',
      '..KGGGGGGGGGGGGK..',
      '..KGGGGYYYYGGGGK..',
      '..KGGGGGGGGGGGGK..',
      '...KGGGKKKKGGGK...',
      '....KWWK..KWWK....',
      '....KWWK..KWWWK...',
      '...KBBBK..KBBBK...',
      '...KBBBBKKBBBBK...',
      '...KKKKKKKKKKKK...',
      '..................',
    ];
    const [chuckC1, ctxChuck1] = createOffscreen(18, 24);
    drawPixelGrid(ctxChuck1, chuckPattern1, chuckPalette);
    this.charginChuck1 = chuckC1;
    const [chuckC2, ctxChuck2] = createOffscreen(18, 24);
    drawPixelGrid(ctxChuck2, chuckPattern2, chuckPalette);
    this.charginChuck2 = chuckC2;

    // Rex (SMW Purple Dinosaur: 16x24 tall + 16x16 squished facing left)
    const rexPalette = {
      '.': 'transparent',
      'K': '#180c24',
      'P': '#7838a8',
      'L': '#b868e8',
      'Y': '#fce078',
      'W': '#fcfcfc',
      'O': '#f88820',
    };
    const rexTallPattern1 = [
      '....KKKKKK......',
      '...KPLLLLLK.....',
      '..KPPLLLLLPK....',
      '.KWWKPPKKPPPK...',
      '.KWKKPPWWPPPK...',
      '.KPPPPPPPPPPOKK.',
      '..KPPPPPPPPPOOWK',
      '..KKKKPPPPPPKKK.',
      '.....KPPPPPK....',
      '....KYYPPPPPK...',
      '...KYYYPPPPPPK..',
      '...KYYYPPPPPWWK.',
      '...KYYPPPPPPPWK.',
      '....KYPPPPPPPK..',
      '....KPPPPPPPPK..',
      '.....KPPPPPPK...',
      '.....KPPKKPPK...',
      '....KPPK..KPPK..',
      '....KPPK..KPPK..',
      '...KOOK....KOOK.',
      '...KYYK....KYYK.',
      '..KKKKK....KKKKK',
      '................',
      '................',
    ];
    const rexTallPattern2 = [
      '....KKKKKK......',
      '...KPLLLLLK.....',
      '..KPPLLLLLPK....',
      '.KWWKPPKKPPPK...',
      '.KWKKPPWWPPPK...',
      '.KPPPPPPPPPPOKK.',
      '..KPPPPPPPPPOOWK',
      '..KKKKPPPPPPKKK.',
      '.....KPPPPPK....',
      '....KYYPPPPPK...',
      '...KYYYPPPPPPK..',
      '...KYYYPPPPPWWK.',
      '...KYYPPPPPPPWK.',
      '....KYPPPPPPPK..',
      '....KPPPPPPPPK..',
      '.....KPPPPPPK...',
      '.....KPPKKPPK...',
      '.....KPPKKPPK...',
      '....KPPK..KPPK..',
      '....KOOK..KOOK..',
      '....KYYK..KYYK..',
      '....KKKKKKKKKK..',
      '................',
      '................',
    ];
    const rexSquishedPattern1 = [
      '................',
      '....KKKKKK......',
      '...KPLLLLLK.....',
      '..KPPLLLLLPK....',
      '.KWWKPPKKPPPK...',
      '.KWKKPPWWPPPK...',
      '.KPPPPPPPPPPOKK.',
      '..KKYYYYPPPPOWK.',
      '..KYYYYYPPPPPWWK',
      '..KYYPPPPPPPPPK.',
      '...KPPPPPPPPPK..',
      '....KPPKKPPKK...',
      '...KOOK..KOOK...',
      '..KYYYK..KYYYK..',
      '..KKKKK..KKKKK..',
      '................',
    ];
    const rexSquishedPattern2 = [
      '................',
      '....KKKKKK......',
      '...KPLLLLLK.....',
      '..KPPLLLLLPK....',
      '.KWWKPPKKPPPK...',
      '.KWKKPPWWPPPK...',
      '.KPPPPPPPPPPOKK.',
      '..KKYYYYPPPPOWK.',
      '..KYYYYYPPPPPWWK',
      '..KYYPPPPPPPPPK.',
      '...KPPPPPPPPPK..',
      '....KPPKKPPKK...',
      '....KOOK.KOOK...',
      '....KYYK.KYYK...',
      '....KKKKKKKKK...',
      '................',
    ];
    const [rxT1, ctxRxT1] = createOffscreen(16, 24);
    drawPixelGrid(ctxRxT1, rexTallPattern1, rexPalette);
    this.rexTall1 = rxT1;
    const [rxT2, ctxRxT2] = createOffscreen(16, 24);
    drawPixelGrid(ctxRxT2, rexTallPattern2, rexPalette);
    this.rexTall2 = rxT2;
    const [rxS1, ctxRxS1] = createOffscreen(16, 16);
    drawPixelGrid(ctxRxS1, rexSquishedPattern1, rexPalette);
    this.rexSquished1 = rxS1;
    const [rxS2, ctxRxS2] = createOffscreen(16, 16);
    drawPixelGrid(ctxRxS2, rexSquishedPattern2, rexPalette);
    this.rexSquished2 = rxS2;

    // Thwomp (SMW Stone Slammer 24x24)
    const thwompPalette = {
      '.': 'transparent',
      'K': '#101420',
      'S': '#607088',
      'L': '#98acc8',
      'D': '#384458',
      'W': '#fcfcfc',
      'R': '#e83838',
    };
    const thwompIdlePattern = [
      '..KK..KK........KK..KK..',
      '.KLLKKLLKKKKKKKKLLKKLLK.',
      'KLLSSSSSSSSSSSSSSSSSSLLK',
      'KLSLLLLLLLLLLLLLLLLLLSDK',
      'KLSLLLLSSSSSSSSSSLLLLSDK',
      '.KLSLLSSDDDDDDDDSSLLSDK.',
      '.KLSLLSSTRRRRRRTSSLLSDK.',
      'KLLSLSDDKWWKKWWKDDSSDLLK',
      'KLSSSDDDKWRKKWRKDDSSSDDK',
      '.KLSSSDDKWWKKWWKDDSSSDK.',
      '.KLSSSDDDDDDDDDDDDSSSDK.',
      'KLLSSSDDKKKKKKKKDDSSDLLK',
      'KLSSSSDDKWWWWWWKDDSSSDDK',
      '.KLSSSDDKWKKKKWKDDSSSDK.',
      '.KLSSSDDKWWWWWWKDDSSSDK.',
      'KLLSSSDDKKKKKKKKDDSSDLLK',
      'KLSSSSDDDDDDDDDDDDSSSDDK',
      '.KLSSSSSSSSSSSSSSSSSSDK.',
      '.KDDDDDDDDDDDDDDDDDDDDK.',
      'KKDDDDDDDDDDDDDDDDDDDDKK',
      'KLLKDDKKDDDDDDDDKKDDKLLK',
      '.KK..KK..KKKKKK..KK..KK.',
      '..........KKKK..........',
      '........................',
    ];
    const thwompAngryPattern = [
      '..KK..KK........KK..KK..',
      '.KLLKKLLKKKKKKKKLLKKLLK.',
      'KLLSSSSSSSSSSSSSSSSSSLLK',
      'KLSLLLLLLLLLLLLLLLLLLSDK',
      'KLSLLLLSSSSSSSSSSLLLLSDK',
      '.KLSLLSSKKDDDDKKSSLLSDK.',
      '.KLSLLSSRKKKKKKRSSLLSDK.',
      'KLLSLSDDKRRKKRRKDDSSDLLK',
      'KLSSSDDDKRRKKRRKDDSSSDDK',
      '.KLSSSDDKWWKKWWKDDSSSDK.',
      '.KLSSSDDDDDDDDDDDDSSSDK.',
      'KLLSSSDDKKKKKKKKDDSSDLLK',
      'KLSSSSDDKWKWWKWKDDSSSDDK',
      '.KLSSSDDKWWWWWWKDDSSSDK.',
      '.KLSSSDDKWKWWKWKDDSSSDK.',
      'KLLSSSDDKKKKKKKKDDSSDLLK',
      'KLSSSSDDDDDDDDDDDDSSSDDK',
      '.KLSSSSSSSSSSSSSSSSSSDK.',
      '.KDDDDDDDDDDDDDDDDDDDDK.',
      'KKDDDDDDDDDDDDDDDDDDDDKK',
      'KLLKDDKKDDDDDDDDKKDDKLLK',
      '.KK..KK..KKKKKK..KK..KK.',
      '..........KKKK..........',
      '........................',
    ];
    const [tw1, ctxTw1] = createOffscreen(24, 24);
    drawPixelGrid(ctxTw1, thwompIdlePattern, thwompPalette);
    this.thwompIdle = tw1;
    const [tw2, ctxTw2] = createOffscreen(24, 24);
    drawPixelGrid(ctxTw2, thwompAngryPattern, thwompPalette);
    this.thwompAngry = tw2;

    // 1. Spike Top (16x16 armored red-spiked beetle facing left)
    const spikeTopPalette = {
      '.': 'transparent',
      'K': '#141018',
      'R': '#c82020',
      'L': '#f85840',
      'W': '#fcfcfc',
      'S': '#405070',
      'Y': '#fce088',
    };
    const spikeTopPattern1 = [
      '.......KK.......',
      '......KWWK......',
      '.....KWWWWK.....',
      '....KKRRRRKK....',
      '..KKLLLLLLLLKK..',
      '.KLLRRRRRRRRLLK.',
      'KLRRRRRRRRRRRRLK',
      'KRRKKKKKKKKKKRRK',
      'KSSWKRRRRRRKWSSK',
      'KSKWKYYYYYYKWKSK',
      'KKKKYYYYYYYYKKKK',
      '.KYYYYYYYYYYYYK.',
      '..KKKKYYYYKKKK..',
      '..KYYK....KYYK..',
      '.KYYYK....KYYYK.',
      '.KKKKK....KKKKK.',
    ];
    const spikeTopPattern2 = [
      '.......KK.......',
      '......KWWK......',
      '.....KWWWWK.....',
      '....KKRRRRKK....',
      '..KKLLLLLLLLKK..',
      '.KLLRRRRRRRRLLK.',
      'KLRRRRRRRRRRRRLK',
      'KRRKKKKKKKKKKRRK',
      'KSSWKRRRRRRKWSSK',
      'KSKWKYYYYYYKWKSK',
      'KKKKYYYYYYYYKKKK',
      '.KYYYYYYYYYYYYK.',
      '..KKKKYYYYKKKK..',
      '...KYYK..KYYK...',
      '...KYYYK.KYYYK..',
      '...KKKKK.KKKKK..',
    ];
    const [st1, ctxSt1] = createOffscreen(16, 16);
    drawPixelGrid(ctxSt1, spikeTopPattern1, spikeTopPalette);
    this.spikeTop1 = st1;
    const [st2, ctxSt2] = createOffscreen(16, 16);
    drawPixelGrid(ctxSt2, spikeTopPattern2, spikeTopPalette);
    this.spikeTop2 = st2;

    // 2. Bob-omb (16x16 walking fuse bomb facing left + flashing lit frames)
    const bobOmbPalette = {
      '.': 'transparent',
      'K': '#101424',
      'B': '#202c58',
      'L': '#4860a8',
      'W': '#fcfcfc',
      'Y': '#f8c828',
      'O': '#f86818',
      'R': '#d82818',
    };
    const bobOmbLitPalette = {
      '.': 'transparent',
      'K': '#280808',
      'B': '#d82818',
      'L': '#ff8860',
      'W': '#fcfcfc',
      'Y': '#fff058',
      'O': '#f86818',
      'R': '#fcfcfc',
    };
    const bobOmbPattern1 = [
      '......KYYK......',
      '.....KYOOYK.....',
      '......KKKK......',
      '....KKKKKKKK....',
      '..KKLLLLLLLLKK..',
      '.KLLBBBBBBBBBBKK',
      'KLLBBWWBBWWBBBKY',
      'KBBBBWWBBWWBBKKY',
      'KBBBBBBBBBBBBKYK',
      'KBBBBBBBBBBBBKYK',
      '.KBBBBBBBBBBKKY.',
      '..KKKKKKKKKKKK..',
      '...KYYK..KYYK...',
      '..KYYYK..KYYYK..',
      '..KKKKK..KKKKK..',
      '................',
    ];
    const bobOmbPattern2 = [
      '.....KOOYK......',
      '......KYYK......',
      '......KKKK......',
      '....KKKKKKKK....',
      '..KKLLLLLLLLKK..',
      '.KLLBBBBBBBBBBKK',
      'KLLBBWWBBWWBBBKY',
      'KBBBBWWBBWWBBKKY',
      'KBBBBBBBBBBBBKYK',
      'KBBBBBBBBBBBBKYK',
      '.KBBBBBBBBBBKKY.',
      '..KKKKKKKKKKKK..',
      '....KYYKKYYK....',
      '...KYYYK.KYYYK..',
      '...KKKKK.KKKKK..',
      '................',
    ];
    const [bo1, ctxBo1] = createOffscreen(16, 16);
    drawPixelGrid(ctxBo1, bobOmbPattern1, bobOmbPalette);
    this.bobOmb1 = bo1;
    const [bo2, ctxBo2] = createOffscreen(16, 16);
    drawPixelGrid(ctxBo2, bobOmbPattern2, bobOmbPalette);
    this.bobOmb2 = bo2;
    const [bol1, ctxBol1] = createOffscreen(16, 16);
    drawPixelGrid(ctxBol1, bobOmbPattern1, bobOmbLitPalette);
    this.bobOmbLit1 = bol1;
    const [bol2, ctxBol2] = createOffscreen(16, 16);
    drawPixelGrid(ctxBol2, bobOmbPattern2, bobOmbLitPalette);
    this.bobOmbLit2 = bol2;

    // 3. Para-Goomba (16x16 winged hopping Goomba)
    const paraGoombaPalette = {
      '.': 'transparent',
      'K': '#180800',
      'B': '#c84c0c',
      'L': '#e87838',
      'T': '#fce0a8',
      'W': '#fcfcfc',
      'C': '#c8e0f8',
    };
    const paraGoombaPattern1 = [
      'KK............KK',
      'KWWK..KKKK..KWWK',
      'KWWCKBBBBBBCKWWK',
      '.KKKBLLLLLLBKKK.',
      '..KBBBBBBBBBBK..',
      '.KBBKKBBBBKKBBK.',
      '.KBBKWKBBKWKBBK.',
      'KBBBKWKBBKWKBBBK',
      'KBBBBBBBBBBBBBBK',
      '.KKKKTTTTTTKKKK.',
      '....KTTTTTTK....',
      '...KTTTTTTTTK...',
      '...KKTTTTTTKK...',
      '..KBBK....KBBK..',
      '.KBBBK....KBBBK.',
      '.KKKKK....KKKKK.',
    ];
    const paraGoombaPattern2 = [
      '......KKKK......',
      '....KBBBBBBK....',
      '...KBBLLLLBBK...',
      '..KBBBBBBBBBBK..',
      'KKBBKKBBBBKKBBKK',
      'KWWBKWKBBKWKBWWK',
      'KWWCKWKBBKWKCWWK',
      '.KKKBBBBBBBBKKK.',
      '.KBBBBBBBBBBBBK.',
      '..KKKTTTTTTKKK..',
      '....KTTTTTTK....',
      '...KTTTTTTTTK...',
      '...KKTTTTTTKK...',
      '....KBBKKBBK....',
      '...KBBBK.KBBBK..',
      '...KKKKK.KKKKK..',
    ];
    const [pg1, ctxPg1] = createOffscreen(16, 16);
    drawPixelGrid(ctxPg1, paraGoombaPattern1, paraGoombaPalette);
    this.paraGoomba1 = pg1;
    const [pg2, ctxPg2] = createOffscreen(16, 16);
    drawPixelGrid(ctxPg2, paraGoombaPattern2, paraGoombaPalette);
    this.paraGoomba2 = pg2;

    // 4. Swoop (16x16 cave bat: hanging + flapping wings)
    const swoopPalette = {
      '.': 'transparent',
      'K': '#140c20',
      'G': '#38a848',
      'L': '#78e878',
      'P': '#9850c8',
      'V': '#c888f8',
      'W': '#fcfcfc',
      'R': '#f84868',
    };
    const swoopHangPattern = [
      '.....KK..KK.....',
      '.....K.KK.K.....',
      '....KKKKKKKK....',
      '...KPPPPPPPPK...',
      '..KPPGGGGGGPPK..',
      '..KPPGLGGGLPPK..',
      '..KPPGKKKKGPPK..',
      '..KPPGGGGGGPPK..',
      '...KPPGGGGPPK...',
      '...KPPWWWWPPK...',
      '....KPPPPPPK....',
      '....KPPKKPPK....',
      '.....KK..KK.....',
      '................',
      '................',
      '................',
    ];
    const swoopFlyPattern1 = [
      'KK............KK',
      'KPK...K..K...KPK',
      'KPVK.KPKKPK.KVPK',
      'KPPPKGGGGGGKPPPK',
      '.KPPKGLGGGLKPPK.',
      '.KPPKGKWWKGKPPK.',
      '..KKKGRKKRGKKK..',
      '....KGGGGGGK....',
      '....KGGWWGGK....',
      '.....KGGGGK.....',
      '.....KK..KK.....',
      '................',
      '................',
      '................',
      '................',
      '................',
    ];
    const swoopFlyPattern2 = [
      '......K..K......',
      '.....KPKKPK.....',
      '....KGGGGGGK....',
      '...KGLGGGGLGK...',
      '...KGKWWWWKGK...',
      '..KPKGRKKRGKPK..',
      '.KPPKGGGGGGKPPK.',
      'KPVK.KGGWGK.KVPK',
      'KPK...KGGK...KPK',
      'KK....K..K....KK',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ];
    const [swH, ctxSwH] = createOffscreen(16, 16);
    drawPixelGrid(ctxSwH, swoopHangPattern, swoopPalette);
    this.swoopHang = swH;
    const [sw1, ctxSw1] = createOffscreen(16, 16);
    drawPixelGrid(ctxSw1, swoopFlyPattern1, swoopPalette);
    this.swoopFly1 = sw1;
    const [sw2, ctxSw2] = createOffscreen(16, 16);
    drawPixelGrid(ctxSw2, swoopFlyPattern2, swoopPalette);
    this.swoopFly2 = sw2;

    // 5. Pokey (16x32 tall spiky desert cactus tower)
    const pokeyPalette = {
      '.': 'transparent',
      'K': '#201808',
      'Y': '#f8c020',
      'L': '#fff070',
      'G': '#48b838',
      'W': '#fcfcfc',
      'R': '#e83828',
    };
    const pokeyPattern1 = [
      '.....KKKKKK.....',
      '....KRRRRRRK....',
      '....KRRLLRRK....',
      '...KKGGGGGGKK...',
      '..KLLYYYYYYLLK..',
      'KKLYYKYYYYKYYLKK',
      '.KYYKWKYYKWKYYK.',
      '.KYYYYYYYYYYYYK.',
      '..KKYYYYYYYYKK..',
      '...KKGGGGGGKK...',
      '..KKYYYYYYYYKK..',
      'KKLYYYYYYYYYYLKK',
      '.KYYYYYYYYYYYYK.',
      '.KYYYYYYYYYYYYK.',
      '..KKYYYYYYYYKK..',
      '...KKGGGGGGKK...',
      '..KKYYYYYYYYKK..',
      'KKLYYYYYYYYYYLKK',
      '.KYYYYYYYYYYYYK.',
      '.KYYYYYYYYYYYYK.',
      '..KKYYYYYYYYKK..',
      '...KKGGGGGGKK...',
      '..KKYYYYYYYYKK..',
      'KKLYYYYYYYYYYLKK',
      '.KYYYYYYYYYYYYK.',
      '.KYYYYYYYYYYYYK.',
      '..KKYYYYYYYYKK..',
      '..KYYKYYYYKYYK..',
      '..KKKK....KKKK..',
      '................',
      '................',
      '................',
    ];
    const pokeyPattern2 = [
      '.....KKKKKK.....',
      '....KRRRRRRK....',
      '....KRRLLRRK....',
      '...KKGGGGGGKK...',
      '..KLLYYYYYYLLK..',
      'KKLYYKYYYYKYYLKK',
      '.KYYKWKYYKWKYYK.',
      '.KYYYYYYYYYYYYK.',
      '..KKYYYYYYYYKK..',
      '...KKGGGGGGKK...',
      '...KKYYYYYYYYKK.',
      '.KKLYYYYYYYYYYLK',
      '..KYYYYYYYYYYYYK',
      '..KYYYYYYYYYYYYK',
      '...KKYYYYYYYYKK.',
      '...KKGGGGGGKK...',
      '..KKYYYYYYYYKK..',
      'KKLYYYYYYYYYYLKK',
      '.KYYYYYYYYYYYYK.',
      '.KYYYYYYYYYYYYK.',
      '..KKYYYYYYYYKK..',
      '...KKGGGGGGKK...',
      '.KKYYYYYYYYKK...',
      'KLYYYYYYYYYYLKK.',
      'KYYYYYYYYYYYYK..',
      'KYYYYYYYYYYYYK..',
      '.KKYYYYYYYYKK...',
      '..KYYK....KYYK..',
      '..KKKK....KKKK..',
      '................',
      '................',
      '................',
    ];
    const [pk1, ctxPk1] = createOffscreen(16, 32);
    drawPixelGrid(ctxPk1, pokeyPattern1, pokeyPalette);
    this.pokey1 = pk1;
    const [pk2, ctxPk2] = createOffscreen(16, 32);
    drawPixelGrid(ctxPk2, pokeyPattern2, pokeyPalette);
    this.pokey2 = pk2;

    // 6. Lakitu (16x24 cloud-riding goggle Koopa)
    const lakituPalette = {
      '.': 'transparent',
      'K': '#101824',
      'G': '#28a830',
      'L': '#70f870',
      'Y': '#fce078',
      'W': '#fcfcfc',
      'C': '#b8e0f8',
      'B': '#204898',
    };
    const lakituPattern1 = [
      '.....KKKKKK.....',
      '....KGGGGGGK....',
      '...KGGYYYYGGK...',
      '..KYKKWWKKWWYK..',
      '..KYKBBBBBBKYK..',
      '..KYYYYYYYYYYK..',
      '...KKYYYYYYKK...',
      '...KGGLLLLGGK...',
      '..KGGGGGGGGGGK..',
      '..KGGGYYYYGGGK..',
      '...KKKKKKKKKK...',
      '..KKWWWWWWWWKK..',
      '.KWWWWWWWWWWWWK.',
      'KWWWWWWWWWWWWWWK',
      'KWWKWWKWWKWWKWWK',
      'KWWKWWKWWKWWKWWK',
      'KWWWWWWWWWWWWWWK',
      '.KWWCCCCCCCCWWK.',
      '..KKCCCCCCCCKK..',
      '....KKKKKKKK....',
      '................',
      '................',
      '................',
      '................',
    ];
    const lakituPattern2 = [
      '................',
      '.....KKKKKK.....',
      '....KGGGGGGK....',
      '...KGGYYYYGGK...',
      '..KYKKWWKKWWYK..',
      '..KYKBBBBBBKYK..',
      '..KYYYYYYYYYYK..',
      '...KKYYYYYYKK...',
      '...KGGLLLLGGK...',
      '..KGGGGGGGGGGK..',
      '..KGGGYYYYGGGK..',
      '...KKKKKKKKKK...',
      '..KKWWWWWWWWKK..',
      '.KWWWWWWWWWWWWK.',
      'KWWWWWWWWWWWWWWK',
      'KWWKWWKWWKWWKWWK',
      'KWWKWWKWWKWWKWWK',
      'KWWWWWWWWWWWWWWK',
      '.KWWCCCCCCCCWWK.',
      '..KKCCCCCCCCKK..',
      '....KKKKKKKK....',
      '................',
      '................',
      '................',
    ];
    const [lk1, ctxLk1] = createOffscreen(16, 24);
    drawPixelGrid(ctxLk1, lakituPattern1, lakituPalette);
    this.lakitu1 = lk1;
    const [lk2, ctxLk2] = createOffscreen(16, 24);
    drawPixelGrid(ctxLk2, lakituPattern2, lakituPalette);
    this.lakitu2 = lk2;

    // 7. Magikoopa (16x24 robed Koopa wizard facing left)
    const magikoopaPalette = {
      '.': 'transparent',
      'K': '#101024',
      'B': '#2048b8',
      'L': '#5898f8',
      'W': '#fcfcfc',
      'Y': '#fce068',
      'M': '#f858d8',
      'C': '#48f8f8',
    };
    const magikoopaPattern1 = [
      '.......KKKK.....',
      '......KLLLLK....',
      '.....KBBBBBBK...',
      '....KBBBBBBBBK..',
      '...KKLLLLLLLLKK.',
      '..KBBBBYYYYBBBBK',
      '...KKYYWWKKYYKK.',
      '...KYWKKKKWWYK..',
      '...KYYYYYYYYYK..',
      '....KKKKKKKKK...',
      '...KBBBBBBBBBK..',
      '..KLLBBBBBBBBBK.',
      'KYYKBBBBBBBBBBBK',
      'KCCKBBBBBBBBBBBK',
      '.KK.KBBBBBBBBBK.',
      '....KBBBBBBBBBK.',
      '...KBBBBBBBBBBBK',
      '...KBBBBBBBBBBBK',
      '...KLLBBBBBBLLBK',
      '....KKKKKKKKKKK.',
      '....KYYK...KYYK.',
      '...KYYYK...KYYYK',
      '...KKKKK...KKKKK',
      '................',
    ];
    const magikoopaCastPattern = [
      '.......KKKK.....',
      '......KLLLLK....',
      '.....KBBBBBBK...',
      '....KBBBBBBBBK..',
      '...KKLLLLLLLLKK.',
      '..KBBBBYYYYBBBBK',
      '...KKYYWWKKYYKK.',
      '...KYWKKKKWWYK..',
      '...KYYYYYYYYYK..',
      '....KKKKKKKKK...',
      'KMM.KBBBBBBBBBK.',
      'KCCKLLBBBBBBBBBK',
      'KYYKBBBBBBBBBBBK',
      '.KK.KBBBBBBBBBBK',
      '....KBBBBBBBBBK.',
      '....KBBBBBBBBBK.',
      '...KBBBBBBBBBBBK',
      '...KBBBBBBBBBBBK',
      '...KLLBBBBBBLLBK',
      '....KKKKKKKKKKK.',
      '....KYYK...KYYK.',
      '...KYYYK...KYYYK',
      '...KKKKK...KKKKK',
      '................',
    ];
    const [mk1, ctxMk1] = createOffscreen(16, 24);
    drawPixelGrid(ctxMk1, magikoopaPattern1, magikoopaPalette);
    this.magikoopa1 = mk1;
    const [mkC, ctxMkC] = createOffscreen(16, 24);
    drawPixelGrid(ctxMkC, magikoopaCastPattern, magikoopaPalette);
    this.magikoopaCast = mkC;

    // 8. Wiggler (24x16 segmented caterpillar: calm yellow w/ flower + enraged red)
    const wigglerCalmPalette = {
      '.': 'transparent',
      'K': '#201008',
      'Y': '#f8b818',
      'L': '#ffe868',
      'N': '#d87018',
      'W': '#fcfcfc',
      'G': '#38b838',
      'B': '#483018',
    };
    const wigglerAngryPalette = {
      '.': 'transparent',
      'K': '#200808',
      'Y': '#d82818',
      'L': '#ff6848',
      'N': '#881010',
      'W': '#fcfcfc',
      'G': '#fcfcfc',
      'B': '#100808',
    };
    const wigglerPattern1 = [
      '....KKWWKK..............',
      '...KWWYYWWK.............',
      '....KKGGKK..............',
      '..KKKKKK..KKKK..KKKK....',
      '.KLLLLLLKKLLLLKKLLLLK...',
      'KLYYYYYKLYYYYYKLYYYYYKK.',
      'KYWWKYYKYNNNNYKYNNNNYLLK',
      'KYBWNYYKYYYYYYKYYYYYYYYK',
      'KYYYYYYKYYYYYYKYYYYYYYYK',
      '.KKKKKK.KKKKKK.KKKKKKKK.',
      '..KBBK...KBBK...KBBK.KBB',
      '..KBBK...KBBK...KBBK.KBB',
      '.KKKKK..KKKKK..KKKKK.KKK',
      '........................',
      '........................',
      '........................',
    ];
    const wigglerPattern2 = [
      '....KKWWKK..............',
      '...KWWYYWWK.............',
      '....KKGGKK..............',
      '..KKKKKK..KKKK..KKKK....',
      '.KLLLLLLKKLLLLKKLLLLK...',
      'KLYYYYYKLYYYYYKLYYYYYKK.',
      'KYWWKYYKYNNNNYKYNNNNYLLK',
      'KYBWNYYKYYYYYYKYYYYYYYYK',
      'KYYYYYYKYYYYYYKYYYYYYYYK',
      '.KKKKKK.KKKKKK.KKKKKKKK.',
      '...KBBK...KBBK..KBBK.KBB',
      '...KBBK...KBBK..KBBK.KBB',
      '...KKKK...KKKK..KKKK.KKK',
      '........................',
      '........................',
      '........................',
    ];
    const wigglerAngryPattern1 = [
      '........................',
      '........................',
      '........................',
      '..KKKKKK..KKKK..KKKK....',
      '.KLLLLLLKKLLLLKKLLLLK...',
      'KLYYYYYKLYYYYYKLYYYYYKK.',
      'KYKKKYYKYNNNNYKYNNNNYLLK',
      'KYWWKYYKYYYYYYKYYYYYYYYK',
      'KYYYYYYKYYYYYYKYYYYYYYYK',
      '.KKKKKK.KKKKKK.KKKKKKKK.',
      '..KBBK...KBBK...KBBK.KBB',
      '..KBBK...KBBK...KBBK.KBB',
      '.KKKKK..KKKKK..KKKKK.KKK',
      '........................',
      '........................',
      '........................',
    ];
    const wigglerAngryPattern2 = [
      '........................',
      '........................',
      '........................',
      '..KKKKKK..KKKK..KKKK....',
      '.KLLLLLLKKLLLLKKLLLLK...',
      'KLYYYYYKLYYYYYKLYYYYYKK.',
      'KYKKKYYKYNNNNYKYNNNNYLLK',
      'KYWWKYYKYYYYYYKYYYYYYYYK',
      'KYYYYYYKYYYYYYKYYYYYYYYK',
      '.KKKKKK.KKKKKK.KKKKKKKK.',
      '...KBBK...KBBK..KBBK.KBB',
      '...KBBK...KBBK..KBBK.KBB',
      '...KKKK...KKKK..KKKK.KKK',
      '........................',
      '........................',
      '........................',
    ];
    const [wg1, ctxWg1] = createOffscreen(24, 16);
    drawPixelGrid(ctxWg1, wigglerPattern1, wigglerCalmPalette);
    this.wiggler1 = wg1;
    const [wg2, ctxWg2] = createOffscreen(24, 16);
    drawPixelGrid(ctxWg2, wigglerPattern2, wigglerCalmPalette);
    this.wiggler2 = wg2;
    const [wga1, ctxWga1] = createOffscreen(24, 16);
    drawPixelGrid(ctxWga1, wigglerAngryPattern1, wigglerAngryPalette);
    this.wigglerAngry1 = wga1;
    const [wga2, ctxWga2] = createOffscreen(24, 16);
    drawPixelGrid(ctxWga2, wigglerAngryPattern2, wigglerAngryPalette);
    this.wigglerAngry2 = wga2;

    // 9. Torpedo Ted (16x16 underwater grinning torpedo facing left)
    const torpedoPalette = {
      '.': 'transparent',
      'K': '#101420',
      'D': '#283450',
      'S': '#607498',
      'W': '#fcfcfc',
      'R': '#d82818',
      'Y': '#fce058',
      'O': '#f87820',
    };
    const torpedoPattern1 = [
      '......KKKKKK....',
      '....KKSSSSSSKK..',
      '..KKDDDDDDDDDDKK',
      '.KRRDDDDWWDDDDDK',
      'KRRRDDDDWKDDKKDK',
      'KRRRDDDDDDDDDDYY',
      'KDDDDWWDDDDDDKOO',
      'KDDDDKKDDDDDDKYY',
      'KDDDDWWDDDDDDKOO',
      '.KDDDDDDDDDDDDKK',
      '..KKDDDDDDDDDDKK',
      '....KKSSSSSSKK..',
      '......KKKKKK....',
      '................',
      '................',
      '................',
    ];
    const torpedoPattern2 = [
      '......KKKKKK....',
      '....KKSSSSSSKK..',
      '..KKDDDDDDDDDDKK',
      '.KRRDDDDWWDDDDDK',
      'KRRRDDDDWKDDKKDK',
      'KRRRDDDDDDDDDKOO',
      'KDDDDWWDDDDDDKYY',
      'KDDDDKKDDDDDDKOO',
      'KDDDDWWDDDDDDKYY',
      '.KDDDDDDDDDDDDKK',
      '..KKDDDDDDDDDDKK',
      '....KKSSSSSSKK..',
      '......KKKKKK....',
      '................',
      '................',
      '................',
    ];
    const [tt1, ctxTt1] = createOffscreen(16, 16);
    drawPixelGrid(ctxTt1, torpedoPattern1, torpedoPalette);
    this.torpedoTed1 = tt1;
    const [tt2, ctxTt2] = createOffscreen(16, 16);
    drawPixelGrid(ctxTt2, torpedoPattern2, torpedoPalette);
    this.torpedoTed2 = tt2;

    // 10. Boom Boom (24x24 horned Koopa mini-boss facing left)
    const boomBoomPalette = {
      '.': 'transparent',
      'K': '#180c08',
      'T': '#e88838',
      'L': '#fcb868',
      'Y': '#fce088',
      'W': '#fcfcfc',
      'R': '#d82818',
      'G': '#287838',
    };
    const boomBoomPattern1 = [
      '......KK........KK......',
      '.....KWWK......KWWK.....',
      '....KTTTTTTTTTTTTTTK....',
      '...KTTLLLLLLLLLLLLTTK...',
      '..KTTLLKKTTTTTTKKLLTTK..',
      '..KTTLKWWKTTTTKWWKLTTK..',
      '..KTTTTWWTTTTTTWWTTTTK..',
      '...KTTTTKWWWWWWKTTTTK...',
      '....KKKKKTTTTTTKKKKK....',
      '..KKRRRRKKKKKKKKRRRRKK..',
      '.KRRRRRRRRGGGGGRRRRRRRK.',
      'KTTKRRRRGGGGGGGGRRRRKTTK',
      'KLTKRRRGGGGGGGGGGGRRKTLK',
      'KTTKRRRGGYYYYYYGGGRRKTTK',
      '.KK.KKRGGYYYYYYGGRKK.KK.',
      '....KRRRRGGGGGGGRRRK....',
      '....KRRRRGGGGGGGRRRK....',
      '.....KKKKKKKKKKKKKK.....',
      '.....KTTTTK..KTTTTK.....',
      '....KTTTTK....KTTTTK....',
      '....KYYYYK....KYYYYK....',
      '...KWWYYWK....KWWYYWK...',
      '...KKKKKKK....KKKKKKK...',
      '........................',
    ];
    const boomBoomPattern2 = [
      '......KK........KK......',
      '.....KWWK......KWWK.....',
      '....KTTTTTTTTTTTTTTK....',
      '...KTTLLLLLLLLLLLLTTK...',
      '..KTTLLKKTTTTTTKKLLTTK..',
      '..KTTLKWWKTTTTKWWKLTTK..',
      '..KTTTTWWTTTTTTWWTTTTK..',
      '...KTTTTKWWWWWWKTTTTK...',
      '....KKKKKTTTTTTKKKKK....',
      '.KKRRRRRKKKKKKKKRRRRRKK.',
      'KTTKRRRRRGGGGGRRRRRRKTTK',
      'KLTKRRRRGGGGGGGGRRRRKTLK',
      '.KKKRRRGGGGGGGGGGGRRRKK.',
      '...KRRRGGYYYYYYGGGRRRK..',
      '....KKRGGYYYYYYGGRKK....',
      '....KRRRRGGGGGGGRRRK....',
      '....KRRRRGGGGGGGRRRK....',
      '.....KKKKKKKKKKKKKK.....',
      '......KTTTTKKTTTTK......',
      '......KTTTTKKTTTTK......',
      '.....KYYYYK..KYYYYK.....',
      '.....KWWYYK..KWWYYK.....',
      '.....KKKKKK..KKKKKK.....',
      '........................',
    ];
    const boomBoomSpinPattern = [
      '........................',
      '........................',
      '......KK........KK......',
      '.....KWWK..KK..KWWK.....',
      '....KRRRRRKWWKRRRRRK....',
      '...KRRRRRRRRRRRRRRRRK...',
      '..KWWKRRRRGGGGRRRRKWWK..',
      '.KWWWWKRRGGGGGGGRRKWWWK.',
      '..KRRRRRGGGGGGGGGRRRRRK.',
      '..KRRRRGGGGGGGGGGGRRRRK.',
      '..KKRRRGGYYYYYYGGGRRRKK.',
      '...KRRRGGYYYYYYGGGRRRK..',
      '...KRRRRGGGGGGGGGRRRRK..',
      '....KRRRRRRRRRRRRRRRK...',
      '.....KKKKKKKKKKKKKKK....',
      '......KTTTK...KTTTK.....',
      '.....KYYYYK...KYYYYK....',
      '.....KKKKKK...KKKKKK....',
      '........................',
      '........................',
      '........................',
      '........................',
      '........................',
      '........................',
    ];
    const [bm1, ctxBm1] = createOffscreen(24, 24);
    drawPixelGrid(ctxBm1, boomBoomPattern1, boomBoomPalette);
    this.boomBoom1 = bm1;
    const [bm2, ctxBm2] = createOffscreen(24, 24);
    drawPixelGrid(ctxBm2, boomBoomPattern2, boomBoomPalette);
    this.boomBoom2 = bm2;
    const [bmS, ctxBmS] = createOffscreen(24, 24);
    drawPixelGrid(ctxBmS, boomBoomSpinPattern, boomBoomPalette);
    this.boomBoomSpin = bmS;

    // Galoomba (SMW 16x16 rounded chestnut mushroom + flipped stun pose)
    const galoombaPalette = {
      '.': 'transparent',
      'K': '#141020',
      'B': '#a84400',
      'L': '#d87020',
      'S': '#f8d890',
      'W': '#fcfcfc',
    };
    const galoombaPattern1 = [
      '.....KKKKKK.....',
      '...KKLLLLLLKK...',
      '..KLLBBBBBBLLK..',
      '.KLBBBBBBBBBBBK.',
      '.KBBWWKBBKWWBBK.',
      'KBBBWKKBBKKWBBBK',
      'KBBBWWKBBKWWBBBK',
      'KBBBBBBBBBBBBBBK',
      'KBBBBSSSSSSBBBBK',
      '.KBBSSSSSSSSBBK.',
      '..KKSSSSSSSSKK..',
      '...KSSKKKKSSK...',
      '..KKBBK..KBBKK..',
      '.KBBKK....KKBBK.',
      '.KKKK......KKKK.',
      '................',
    ];
    const galoombaPattern2 = [
      '.....KKKKKK.....',
      '...KKLLLLLLKK...',
      '..KLLBBBBBBLLK..',
      '.KLBBBBBBBBBBBK.',
      '.KBBWWKBBKWWBBK.',
      'KBBBWKKBBKKWBBBK',
      'KBBBWWKBBKWWBBBK',
      'KBBBBBBBBBBBBBBK',
      'KBBBBSSSSSSBBBBK',
      '.KBBSSSSSSSSBBK.',
      '..KKSSSSSSSSKK..',
      '...KSSKKKKSSK...',
      '...KBBK..KBBKK..',
      '...KKKK...KBBBK.',
      '..........KKKK..',
      '................',
    ];
    const galoombaFlippedPattern = [
      '.KKKK......KKKK.',
      '.KBBKK....KKBBK.',
      '..KKBBK..KBBKK..',
      '...KSSKKKKSSK...',
      '..KKSSSSSSSSKK..',
      '.KBBSSSSSSSSBBK.',
      'KBBBBSSSSSSBBBBK',
      'KBBBBBBBBBBBBBBK',
      'KBBBWWKBBKWWBBBK',
      'KBBBWKKBBKKWBBBK',
      '.KBBWWKBBKWWBBK.',
      '.KLBBBBBBBBBBBK.',
      '..KLLBBBBBBLLK..',
      '...KKLLLLLLKK...',
      '.....KKKKKK.....',
      '................',
    ];
    const [ga1, ctxGa1] = createOffscreen(16, 16);
    drawPixelGrid(ctxGa1, galoombaPattern1, galoombaPalette);
    this.galoomba1 = ga1;
    const [ga2, ctxGa2] = createOffscreen(16, 16);
    drawPixelGrid(ctxGa2, galoombaPattern2, galoombaPalette);
    this.galoomba2 = ga2;
    const [gaF, ctxGaF] = createOffscreen(16, 16);
    drawPixelGrid(ctxGaF, galoombaFlippedPattern, galoombaPalette);
    this.galoombaFlipped = gaF;

    // Chain Chomp (20x20 snapping black iron sphere)
    const chompPalette = {
      '.': 'transparent',
      'K': '#101018',
      'D': '#282c40',
      'G': '#687490',
      'W': '#fcfcfc',
      'R': '#d82820',
    };
    const chainChompPattern1 = [
      '......KKKKKKKK......',
      '....KKGGGGDDDDKK....',
      '...KGGDDDDDDDDDDK...',
      '..KGDDDDWWKDDWWDDK..',
      '.KGDDDDWWKKDWWKKDDK.',
      '.KDDDDDWWKKDWWKKDDK.',
      'KDDDDDDDDDDDDDDDDDDK',
      'KDDDDDDDDDDDDDDDDDDK',
      'KDDDDKKWWKKWWKKWWWWK',
      'KDDDKRRRRRRRRRRRRWWK',
      'KDDKRRRRRRRRRRRRRRKK',
      'KDDKRRRRRRRRRRRRWWK.',
      'KDDDKWWKKWWKKWWWWK..',
      '.KDDDDDDDDDDDDDDK...',
      '.KDDDDDDDDDDDDDDK...',
      '..KDDDDDDDDDDDDK....',
      '...KDDDDDDDDDDK.....',
      '....KKDDDDDDKK......',
      '......KKKKKK........',
      '....................',
    ];
    const chainChompPattern2 = [
      '......KKKKKKKK......',
      '....KKGGGGDDDDKK....',
      '...KGGDDDDDDDDDDK...',
      '..KGDDDDWWKDDWWDDK..',
      '.KGDDDDWWKKDWWKKDDK.',
      '.KDDDDDWWKKDWWKKDDK.',
      'KDDDDDDDDDDDDDDDDDDK',
      'KDDDDDDDDKKWWKKWWWWK',
      'KDDDDDDDKRRRRRRRRWWK',
      'KDDDDDDKRRRRRRRRRKK.',
      'KDDDDDDKRRRRRRRRRKK.',
      'KDDDDDDDKRRRRRRRRWWK',
      'KDDDDDDDDKKWWKKWWWWK',
      '.KDDDDDDDDDDDDDDK...',
      '.KDDDDDDDDDDDDDDK...',
      '..KDDDDDDDDDDDDK....',
      '...KDDDDDDDDDDK.....',
      '....KKDDDDDDKK......',
      '......KKKKKK........',
      '....................',
    ];
    const [chmp1, ctxChmp1] = createOffscreen(20, 20);
    drawPixelGrid(ctxChmp1, chainChompPattern1, chompPalette);
    this.chainChomp1 = chmp1;
    const [chmp2, ctxChmp2] = createOffscreen(20, 20);
    drawPixelGrid(ctxChmp2, chainChompPattern2, chompPalette);
    this.chainChomp2 = chmp2;

    // Shy Guy (16x16 hooded red tunic & white oval mask)
    const shyGuyPalette = {
      '.': 'transparent',
      'K': '#141020',
      'R': '#d82818',
      'D': '#90140c',
      'W': '#fcfcfc',
      'S': '#c8d0e0',
      'B': '#3050a8',
    };
    const shyGuyPattern1 = [
      '.....KKKKKK.....',
      '...KKRRRRRRKK...',
      '..KRRRRRRRRRRK..',
      '.KRRKWWWWWWKRRK.',
      '.KRKWWWWWWWWKRK.',
      '.KRKWWKKWWKKWRK.',
      '.KRKWWKKWWKKWRK.',
      '.KRKWWWWWWWWKRK.',
      '.KRKSWWKKWWSKRK.',
      '..KKKRRRRRRKKK..',
      '..KRRRRBBBRRRK..',
      '..KDRRRRRRRRDK..',
      '..KDDKRRRRKDDK..',
      '..KBBK....KBBK..',
      '.KBBBK....KBBBK.',
      '.KKKKK....KKKKK.',
    ];
    const shyGuyPattern2 = [
      '.....KKKKKK.....',
      '...KKRRRRRRKK...',
      '..KRRRRRRRRRRK..',
      '.KRRKWWWWWWKRRK.',
      '.KRKWWWWWWWWKRK.',
      '.KRKWWKKWWKKWRK.',
      '.KRKWWKKWWKKWRK.',
      '.KRKWWWWWWWWKRK.',
      '.KRKSWWKKWWSKRK.',
      '..KKKRRRRRRKKK..',
      '..KRRRRBBBRRRK..',
      '..KDRRRRRRRRDK..',
      '..KDDKRRRRKDDK..',
      '...KBBK..KBBKK..',
      '...KKKK..KBBBK..',
      '.........KKKKK..',
    ];
    const [sg1, ctxSg1] = createOffscreen(16, 16);
    drawPixelGrid(ctxSg1, shyGuyPattern1, shyGuyPalette);
    this.shyGuy1 = sg1;
    const [sg2, ctxSg2] = createOffscreen(16, 16);
    drawPixelGrid(ctxSg2, shyGuyPattern2, shyGuyPalette);
    this.shyGuy2 = sg2;

    // Koopatrol (16x24 horned steel-helmet armored knight + 16x16 shell)
    const koopatrolPalette = {
      '.': 'transparent',
      'K': '#141020',
      'M': '#7888a8',
      'L': '#c8d4e8',
      'D': '#404c68',
      'W': '#fcfcfc',
      'R': '#d82820',
      'Y': '#f8d048',
    };
    const koopatrolPattern1 = [
      '.......KK.......',
      '......KLLK......',
      '.....KLMMLK.....',
      '....KMMMMMMK....',
      '...KMMWWWWMMK...',
      '..KMMWWKKWWMMK..',
      '..KMDDDDDDDDMK..',
      '...KKMMYYMMKK...',
      '....KYYYYYYK....',
      '...KKDDDDDDKK...',
      '..KDDMMMMMMKKK..',
      '.KDDMMLMMLLMMDK.',
      '.KDMMLMMMMMMLDK.',
      'KWWKMMMMMMMMDK..',
      '.KKDMMMMMMMMDK..',
      '.KDDMDDDDDDMDK..',
      '..KDDDDDDDDDDK..',
      '..KKKYYYYYYKKK..',
      '...KYYK..KYYK...',
      '..KMMK....KMMK..',
      '..KDDK....KDDK..',
      '.KDDDK....KDDDK.',
      '.KKKKK....KKKKK.',
      '................',
    ];
    const koopatrolPattern2 = [
      '.......KK.......',
      '......KLLK......',
      '.....KLMMLK.....',
      '....KMMMMMMK....',
      '...KMMWWWWMMK...',
      '..KMMWWKKWWMMK..',
      '..KMDDDDDDDDMK..',
      '...KKMMYYMMKK...',
      '....KYYYYYYK....',
      '...KKDDDDDDKK...',
      '..KDDMMMMMMKKK..',
      '.KDDMMLMMLLMMDK.',
      '.KDMMLMMMMMMLDK.',
      'KWWKMMMMMMMMDK..',
      '.KKDMMMMMMMMDK..',
      '.KDDMDDDDDDMDK..',
      '..KDDDDDDDDDDK..',
      '..KKKYYYYYYKKK..',
      '...KYYK..KYYK...',
      '...KMMK..KMMKK..',
      '...KKKK...KDDK..',
      '..........KDDDK.',
      '..........KKKKK.',
      '................',
    ];
    const koopatrolShellPattern = [
      '................',
      '.......KK.......',
      '......KLLK......',
      '....KKMMMMKK....',
      '...KMMLMMLMMK...',
      '..KMMMMMMMMMMK..',
      '.KDMMLMMMMMMLDK.',
      '.KDMMMMMMMMMMDK.',
      'KWWKDDDDDDDDKWWK',
      '.KKDDDDDDDDDDKK.',
      '..KMMMMMMMMMMK..',
      '..KYYYYYYYYYYK..',
      '...KYYYYYYYYK...',
      '....KKKKKKKK....',
      '................',
      '................',
    ];
    const [kp1, ctxKp1] = createOffscreen(16, 24);
    drawPixelGrid(ctxKp1, koopatrolPattern1, koopatrolPalette);
    this.koopatrol1 = kp1;
    const [kp2, ctxKp2] = createOffscreen(16, 24);
    drawPixelGrid(ctxKp2, koopatrolPattern2, koopatrolPalette);
    this.koopatrol2 = kp2;
    const [kpS, ctxKpS] = createOffscreen(16, 16);
    drawPixelGrid(ctxKpS, koopatrolShellPattern, koopatrolPalette);
    this.koopatrolShell = kpS;

    // Fire Bro (16x24 red-helmeted fireball-spitting bro)
    const fireBroPalette = {
      '.': 'transparent',
      'K': '#141020',
      'R': '#d82818',
      'O': '#fc9838',
      'Y': '#f8d878',
      'W': '#fcfcfc',
    };
    const fireBroPattern1 = [
      '....KKKKKKKK....',
      '...KRRRRRRRRK...',
      '..KRRWWKKWWRRK..',
      '..KRWWWKKWWWRK..',
      '..KRYYYYYYYYRK..',
      '..KYYYYKKYYYYK..',
      '...KKYYYYYYKK...',
      '..KKRRRRRRRRKK..',
      '.KRROORRRROORRK.',
      'KROOORRRRRROOORK',
      'KRROORRRRRROORRK',
      '.KRRRRRRRRRRRRK.',
      '.KYYYYRRRRYYYYK.',
      '..KYYRRRRRRYYK..',
      '..KYYRRRRRRYYK..',
      '...KKYYYYYYKK...',
      '....KYYKKYYK....',
      '....KYY..YYK....',
      '...KRRK..KRRK...',
      '..KRRRK..KRRRK..',
      '..KKKKK..KKKKK..',
      '................',
      '................',
      '................',
    ];
    const fireBroPattern2 = [
      '....KKKKKKKK....',
      '...KRRRRRRRRK...',
      '..KRRWWKKWWRRK..',
      '..KRWWWKKWWWRK..',
      '..KRYYYYYYYYRK..',
      '..KYYYYKKYYYYK..',
      '...KKYYYYYYKK...',
      '..KKRRRRRRRRKK..',
      '.KRROORRRROORRK.',
      'KROOORRRRRROOORK',
      'KRROORRRRRROORRK',
      '.KRRRRRRRRRRRRK.',
      '.KYYYYRRRRYYYYK.',
      '..KYYRRRRRRYYK..',
      '..KYYRRRRRRYYK..',
      '...KKYYYYYYKK...',
      '....KYYKKYYK....',
      '....KYY..YYK....',
      '....KRRKKRRKK...',
      '....KKKKKRRRK...',
      '........KKKKK...',
      '................',
      '................',
      '................',
    ];
    const [fb1, ctxFb1] = createOffscreen(16, 24);
    drawPixelGrid(ctxFb1, fireBroPattern1, fireBroPalette);
    this.fireBro1 = fb1;
    const [fb2, ctxFb2] = createOffscreen(16, 24);
    drawPixelGrid(ctxFb2, fireBroPattern2, fireBroPalette);
    this.fireBro2 = fb2;

    // Boomerang Bro (16x24 blue-helmeted boomerang-throwing bro)
    const boomerangBroPalette = {
      '.': 'transparent',
      'K': '#141020',
      'B': '#2058c8',
      'C': '#68b8ff',
      'Y': '#f8d878',
      'W': '#fcfcfc',
    };
    const boomerangBroPattern1 = [
      '....KKKKKKKK....',
      '...KBBBBBBBBK...',
      '..KBBWWKKWWBBK..',
      '..KBWWWKKWWWBK..',
      '..KBYYYYYYYYBK..',
      '..KYYYYKKYYYYK..',
      '...KKYYYYYYKK...',
      '..KKBBBBBBBBKK..',
      '.KBBCCBBBBCCBBK.',
      'KBCCCBBBBBBCCCBK',
      'KBBCCBBBBBBCCBBK',
      '.KBBBBBBBBBBBBK.',
      '.KYYYYBBBBYYYYK.',
      '..KYYBBBBBBYYK..',
      '..KYYBBBBBBYYK..',
      '...KKYYYYYYKK...',
      '....KYYKKYYK....',
      '....KYY..YYK....',
      '...KBBK..KBBK...',
      '..KBBBK..KBBBK..',
      '..KKKKK..KKKKK..',
      '................',
      '................',
      '................',
    ];
    const boomerangBroPattern2 = [
      '....KKKKKKKK....',
      '...KBBBBBBBBK...',
      '..KBBWWKKWWBBK..',
      '..KBWWWKKWWWBK..',
      '..KBYYYYYYYYBK..',
      '..KYYYYKKYYYYK..',
      '...KKYYYYYYKK...',
      '..KKBBBBBBBBKK..',
      '.KBBCCBBBBCCBBK.',
      'KBCCCBBBBBBCCCBK',
      'KBBCCBBBBBBCCBBK',
      '.KBBBBBBBBBBBBK.',
      '.KYYYYBBBBYYYYK.',
      '..KYYBBBBBBYYK..',
      '..KYYBBBBBBYYK..',
      '...KKYYYYYYKK...',
      '....KYYKKYYK....',
      '....KYY..YYK....',
      '....KBBKKBBKK...',
      '....KKKKKBBBK...',
      '........KKKKK...',
      '................',
      '................',
      '................',
    ];
    const [bb1, ctxBb1] = createOffscreen(16, 24);
    drawPixelGrid(ctxBb1, boomerangBroPattern1, boomerangBroPalette);
    this.boomerangBro1 = bb1;
    const [bb2, ctxBb2] = createOffscreen(16, 24);
    drawPixelGrid(ctxBb2, boomerangBroPattern2, boomerangBroPalette);
    this.boomerangBro2 = bb2;

    // Fuzzy (16x16 spiky grinning black void sprite)
    const fuzzyPalette = {
      '.': 'transparent',
      'K': '#101018',
      'G': '#485068',
      'W': '#fcfcfc',
      'R': '#d82820',
    };
    const fuzzyPattern1 = [
      '.K....KK....K...',
      '..KK.KGGK.KK....',
      '..KGGKKKKGGK..K.',
      'K.KKKKKKKKKK.KK.',
      '.KKKKKKKKKKKKK..',
      '.KKWWKKWWKKWWKK.',
      'KKKWWKKWWKKWWKKK',
      '.KKKKKKKKKKKKKK.',
      'KKKWWWWWWWWWWKK.',
      '.KKWRWRWRWRWKKK.',
      '..KWWWWWWWWWWK..',
      '.KKKKKKKKKKKKKK.',
      'KK..KKKKKKK..KK.',
      '...KK..KK..KK...',
      '..K....K....K...',
      '................',
    ];
    const fuzzyPattern2 = [
      '...K...KK...K...',
      '..KKK.KGGK.KKK..',
      '.KGGKKKKKKKKGGK.',
      '..KKKKKKKKKKKK..',
      'KKKWWKKWWKKWWKK.',
      '.KKWWKKWWKKWWKKK',
      'KKKKKKKKKKKKKK..',
      '.KKWWWWWWWWWWKKK',
      'KKKWRWRWRWRWKK..',
      '.KKWWWWWWWWWWK..',
      '..KKKKKKKKKKKKK.',
      '.KK.KKKKKKKK.KK.',
      '.K...KK..KK...K.',
      '.....K....K.....',
      '................',
      '................',
    ];
    const [fz1, ctxFz1] = createOffscreen(16, 16);
    drawPixelGrid(ctxFz1, fuzzyPattern1, fuzzyPalette);
    this.fuzzy1 = fz1;
    const [fz2, ctxFz2] = createOffscreen(16, 16);
    drawPixelGrid(ctxFz2, fuzzyPattern2, fuzzyPalette);
    this.fuzzy2 = fz2;

    // Sumo Bro (18x24 burly top-knotted castle lightning/fire stomper)
    const sumoPalette = {
      '.': 'transparent',
      'K': '#141020',
      'B': '#883810',
      'O': '#e07828',
      'Y': '#fce078',
      'G': '#289830',
      'W': '#fcfcfc',
      'R': '#d82818',
    };
    const sumoPattern1 = [
      '......KKKKKK......',
      '.....KBBBBBBK.....',
      '....KGGWWWWGGK....',
      '...KGGGGGGGGGGK...',
      '..KGGGWWKKWWGGGK..',
      '..KGGWKKGGKKWGGK..',
      '..KGGYYYYYYYYGGK..',
      '...KKYYRRRRYYKK...',
      '..KKOOOOOOOOOOKK..',
      '.KOOOOOOOOOOOOOOK.',
      'KOOYYYYYYYYYYYYOOK',
      'KOYYYYYYYYYYYYYYOK',
      'KKYYYYYYYYYYYYYYKK',
      '.KYYYYYYYYYYYYYYK.',
      '.KYYKKKKKKKKKKYYK.',
      '.KYYKRRRRRRRRKYYK.',
      '..KKKRRRRRRRRKKK..',
      '...KYYYYKKYYYYK...',
      '..KYYYK....KYYYK..',
      '..KBBBK....KBBBK..',
      '.KBBBBK....KBBBBK.',
      '.KKKKKK....KKKKKK.',
      '..................',
      '..................',
    ];
    const sumoPattern2 = [
      '......KKKKKK......',
      '.....KBBBBBBK.....',
      '....KGGWWWWGGK....',
      '...KGGGGGGGGGGK...',
      '..KGGGWWKKWWGGGK..',
      '..KGGWKKGGKKWGGK..',
      '..KGGYYYYYYYYGGK..',
      '...KKYYRRRRYYKK...',
      '..KKOOOOOOOOOOKK..',
      '.KOOOOOOOOOOOOOOK.',
      'KOOYYYYYYYYYYYYOOK',
      'KOYYYYYYYYYYYYYYOK',
      'KKYYYYYYYYYYYYYYKK',
      '.KYYYYYYYYYYYYYYK.',
      '.KYYKKKKKKKKKKYYK.',
      '.KYYKRRRRRRRRKYYK.',
      '..KKKRRRRRRRRKKK..',
      '...KYYYYKKYYYYK...',
      '...KYYYK..KYYYKK..',
      '...KKKKK..KBBBBK..',
      '..........KBBBBK..',
      '..........KKKKKK..',
      '..................',
      '..................',
    ];
    const [sb1, ctxSb1] = createOffscreen(18, 24);
    drawPixelGrid(ctxSb1, sumoPattern1, sumoPalette);
    this.sumoBro1 = sb1;
    const [sb2, ctxSb2] = createOffscreen(18, 24);
    drawPixelGrid(ctxSb2, sumoPattern2, sumoPalette);
    this.sumoBro2 = sb2;

    // Urchin (16x16 spiky purple sea urchin)
    const urchinPalette = {
      '.': 'transparent',
      'K': '#141020',
      'P': '#8838b8',
      'L': '#d888f8',
      'W': '#fcfcfc',
      'Y': '#fce078',
    };
    const urchinPattern1 = [
      '.......KK.......',
      '..K...KLLK...K..',
      '..KK.KPPPPK.KK..',
      '...KKPPPPPPKK...',
      '.KKPPPPPPPPPPKK.',
      'KLLPPWWKKWWPPLLK',
      '.KKPPWKPPKWPPKK.',
      'KKPPPWWKKWWPPPKK',
      'KPPPPPPPPPPPPPPK',
      '.KKPPPPPPPPPPKK.',
      'KLLPPPPPPPPPPPLK',
      '.KKPPPPPPPPPPKK.',
      '...KKPPPPPPKK...',
      '..KK.KPPPPK.KK..',
      '..K...KLLK...K..',
      '.......KK.......',
    ];
    const urchinPattern2 = [
      '......KKKK......',
      '.KK...KLLK...KK.',
      '..KK.KPPPPK.KK..',
      '..KPPPPPPPPPPK..',
      'KLLPPPPPPPPPPPLK',
      '.KKPPWWKKWWPPKK.',
      '.KKPPWKPPKWPPKK.',
      'KKPPPWWKKWWPPPKK',
      'KPPPPPPPPPPPPPPK',
      '.KKPPPPPPPPPPKK.',
      'KLLPPPPPPPPPPPLK',
      '..KPPPPPPPPPPK..',
      '..KK.KPPPPK.KK..',
      '.KK...KLLK...KK.',
      '......KKKK......',
      '................',
    ];
    const [ur1, ctxUr1] = createOffscreen(16, 16);
    drawPixelGrid(ctxUr1, urchinPattern1, urchinPalette);
    this.urchin1 = ur1;
    const [ur2, ctxUr2] = createOffscreen(16, 16);
    drawPixelGrid(ctxUr2, urchinPattern2, urchinPalette);
    this.urchin2 = ur2;

    // Bowser Jr. (20x24 spiky green shell mini-boss with white bandana bib)
    const bowserJrPalette = {
      '.': 'transparent',
      'K': '#141020',
      'G': '#28a830',
      'L': '#78f868',
      'Y': '#fce078',
      'O': '#fc9838',
      'W': '#fcfcfc',
      'R': '#d82820',
    };
    const bowserJrPattern1 = [
      '......KKKKKKKK......',
      '.....KRRRRRRRRK.....',
      '....KRRLLLLLLRRK....',
      '...KLLGGGGGGGGLLK...',
      '...KGGWWKGGKWWGGK...',
      '...KGGWKKGGKKWGGK...',
      '..KYYYGGGGGGGGYYYK..',
      '..KYYYYYYYYYYYYYYK..',
      '...KKWWWWWWWWWWKK...',
      '..KWWWWKKWWKKWWWWK..',
      '.KWKWWKWWKKWWKWWKWK.',
      '.KGGWWWWWWWWWWWWGGK.',
      'KLLGGGGGGGGGGGGGGLLK',
      'KWWGGGGGGGGGGGGGGWWK',
      '.KKGGGGGYYYYGGGGGGKK',
      '..KGGGGYYYYYYGGGGK..',
      '..KGGGGYYYYYYGGGGK..',
      '...KKKKGGGGGGKKKK...',
      '....KGGK....KGGK....',
      '...KYYYK....KYYYK...',
      '..KWWYYK....KWWYYK..',
      '..KKKKKK....KKKKKK..',
      '....................',
      '....................',
    ];
    const bowserJrPattern2 = [
      '......KKKKKKKK......',
      '.....KRRRRRRRRK.....',
      '....KRRLLLLLLRRK....',
      '...KLLGGGGGGGGLLK...',
      '...KGGWWKGGKWWGGK...',
      '...KGGWKKGGKKWGGK...',
      '..KYYYGGGGGGGGYYYK..',
      '..KYYYYYYYYYYYYYYK..',
      '...KKWWWWWWWWWWKK...',
      '..KWWWWKKWWKKWWWWK..',
      '.KWKWWKWWKKWWKWWKWK.',
      '.KGGWWWWWWWWWWWWGGK.',
      'KLLGGGGGGGGGGGGGGLLK',
      'KWWGGGGGGGGGGGGGGWWK',
      '.KKGGGGGYYYYGGGGGGKK',
      '..KGGGGYYYYYYGGGGK..',
      '..KGGGGYYYYYYGGGGK..',
      '...KKKKGGGGGGKKKK...',
      '....KGGK....KGGK....',
      '....KYYYK...KYYYKK..',
      '....KKKKK...KWWYYK..',
      '............KKKKKK..',
      '....................',
      '....................',
    ];
    const bowserJrShellPattern = [
      '....................',
      '....................',
      '......KK....KK......',
      '.....KWWK..KWWK.....',
      '....KGGGGGGGGGGK....',
      '...KGGGGWWWWGGGGK...',
      '..KGGGGGWWWWGGGGGK..',
      '.KWWGGGGGGGGGGGGWWK.',
      '.KWWGGGGGGGGGGGGWWK.',
      '..KGGGGGGGGGGGGGGK..',
      '..KYYYYYYYYYYYYYYK..',
      '...KYYYYYYYYYYYYK...',
      '....KKKKKKKKKKKK....',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
    ];
    const [bj1, ctxBj1] = createOffscreen(20, 24);
    drawPixelGrid(ctxBj1, bowserJrPattern1, bowserJrPalette);
    this.bowserJr1 = bj1;
    const [bj2, ctxBj2] = createOffscreen(20, 24);
    drawPixelGrid(ctxBj2, bowserJrPattern2, bowserJrPalette);
    this.bowserJr2 = bj2;
    const [bjS, ctxBjS] = createOffscreen(20, 24);
    drawPixelGrid(ctxBjS, bowserJrShellPattern, bowserJrPalette);
    this.bowserJrShell = bjS;

    // Yoshi (SMW Green Dinosaur Mount 20x20 facing right)
    const yoshiPalette = {
      '.': 'transparent',
      'K': '#141020',
      'G': '#28c838',
      'D': '#108820',
      'L': '#70f870',
      'W': '#fcfcfc',
      'R': '#d82800',
      'O': '#f87818',
      'Y': '#fce078',
      'P': '#ff5a96',
    };
    const yoshiIdlePattern = [
      '.........KKKK.......',
      '........KWWWWK......',
      '.......KWWKWWWK.....',
      '......KGGWKWWGKKKK..',
      '......KGGGGLLGGGGGK.',
      '....KRKGGGGGGGGGGWWK',
      '....KKKGGWWWWWWGGGGK',
      '.....KRKWWWWWWGGGGKK',
      '......KKGGWWWWKKKK..',
      '....KKRRRRGGGKK.....',
      '..KKGGRRRRWWWGK.....',
      '.KGGGGKKKKWWWGK.....',
      'KKDGGGGGGGWWGGK.....',
      'KGGGGGGGGWWWWGK.....',
      '.KKKKGGGGGGDDKK.....',
      '....KGGDDGGGGK......',
      '....KGGK..KGGK......',
      '....KOOK..KOOK......',
      '...KOOOYK.KOOOYK....',
      '...KKKKKK.KKKKKK....',
    ];
    const yoshiWalkPattern = [
      '..........KKKK......',
      '.........KWWWWK.....',
      '........KWWKWWWK....',
      '.......KGGWKWWGKKKK.',
      '.......KGGGGLLGGGGGK',
      '....KR.KGGGGGGGGGWWK',
      '....KKKGGWWWWWWGGGGK',
      '.....KRKWWWWWWGGGGKK',
      '......KKGGWWWWKKKK..',
      '....KKRRRRGGGKK.....',
      '.KKGGGRRRRWWWGK.....',
      'KKGGGGKKKKWWWGK.....',
      '.KKGGGGGGGWWGGK.....',
      '..KGGGGGGWWWWGK.....',
      '...KKKGGGGGGDDKK....',
      '....KGGDDGGGGK......',
      '...KGGK...KGGKK.....',
      '..KOOK....KOOOYK....',
      '..KOOOYK...KKKKK....',
      '..KKKKKK............',
    ];
    const yoshiJumpPattern = [
      '.........KKKK.......',
      '........KWWWWK......',
      '.......KWWKWWWK.....',
      '......KGGWKWWGKKKK..',
      '......KGGGGLLGGGGGK.',
      '....KRKGGGGGGGGGGWWK',
      '....KKKGGWWWWWWGGGGK',
      '.....KRKWWWWWWGGGGKK',
      '......KKGGWWWWKKKK..',
      '....KKRRRRGGGKK.....',
      '..KKGGRRRRWWWGK.....',
      '.KGGGGKKKKWWWGK.....',
      'KKDGGGGGGGWWGGK.....',
      'KGGGGGGGGWWWWGK.....',
      '.KKKKGGGGGGDDKK.....',
      '...KKGGDDGGGGKK.....',
      '..KOOKK..KKOOOK.....',
      '..KOOOYKKKOOOYK.....',
      '..KKKKKKKKKKKKK.....',
      '....................',
    ];
    const yoshiTonguePattern = [
      '..........KKKK......',
      '.........KWWWWK.....',
      '........KWWKWWWK....',
      '.......KGGWKWWGKKKK.',
      '.......KGGGGLLGGGGGK',
      '....KR.KGGGGGGGGGWWK',
      '....KKKGGWWWWWWPPPPK',
      '.....KRKWWWWWWPPPPPP',
      '......KKGGWWWWKKKK..',
      '....KKRRRRGGGKK.....',
      '..KKGGRRRRWWWGK.....',
      '.KGGGGKKKKWWWGK.....',
      'KKDGGGGGGGWWGGK.....',
      'KGGGGGGGGWWWWGK.....',
      '.KKKKGGGGGGDDKK.....',
      '....KGGDDGGGGK......',
      '....KGGK..KGGK......',
      '....KOOK..KOOK......',
      '...KOOOYK.KOOOYK....',
      '...KKKKKK.KKKKKK....',
    ];

    const [cYoshiIdle, ctxYoshiIdle] = createOffscreen(20, 20);
    drawPixelGrid(ctxYoshiIdle, yoshiIdlePattern, yoshiPalette);
    this.yoshiIdle = cYoshiIdle;

    const [cYoshiWalk, ctxYoshiWalk] = createOffscreen(20, 20);
    drawPixelGrid(ctxYoshiWalk, yoshiWalkPattern, yoshiPalette);
    this.yoshiWalk = cYoshiWalk;

    const [cYoshiJump, ctxYoshiJump] = createOffscreen(20, 20);
    drawPixelGrid(ctxYoshiJump, yoshiJumpPattern, yoshiPalette);
    this.yoshiJump = cYoshiJump;

    const [cYoshiTongue, ctxYoshiTongue] = createOffscreen(20, 20);
    drawPixelGrid(ctxYoshiTongue, yoshiTonguePattern, yoshiPalette);
    this.yoshiTongue = cYoshiTongue;
  }

  private generateTiles() {
    // 1. Ground Overworld Tile (16x16)
    const [cGround, ctxGround] = createOffscreen(16, 16);
    ctxGround.fillStyle = NES_COLORS.GROUND_ORANGE;
    ctxGround.fillRect(0, 0, 16, 16);
    // highlight top & left
    ctxGround.fillStyle = NES_COLORS.GROUND_LIGHT;
    ctxGround.fillRect(0, 0, 16, 2);
    ctxGround.fillRect(0, 0, 2, 16);
    // dark edges
    ctxGround.fillStyle = NES_COLORS.GROUND_DARK;
    ctxGround.fillRect(0, 14, 16, 2);
    ctxGround.fillRect(14, 0, 2, 16);
    // stone textures
    ctxGround.fillRect(4, 4, 3, 3);
    ctxGround.fillRect(10, 8, 3, 3);
    this.tileGround = cGround;

    // Underground Ground Tile (Blue/Black theme)
    const [cGroundUg, ctxGroundUg] = createOffscreen(16, 16);
    ctxGroundUg.fillStyle = '#0058b8';
    ctxGroundUg.fillRect(0, 0, 16, 16);
    ctxGroundUg.fillStyle = '#68a0fc';
    ctxGroundUg.fillRect(0, 0, 16, 2);
    ctxGroundUg.fillRect(0, 0, 2, 16);
    ctxGroundUg.fillStyle = '#000000';
    ctxGroundUg.fillRect(0, 14, 16, 2);
    ctxGroundUg.fillRect(14, 0, 2, 16);
    ctxGroundUg.fillRect(4, 4, 3, 3);
    ctxGroundUg.fillRect(10, 8, 3, 3);
    this.tileGroundUnderground = cGroundUg;

    // 2. Breakable Brick Tile (16x16)
    const [cBrick, ctxBrick] = createOffscreen(16, 16);
    ctxBrick.fillStyle = NES_COLORS.BRICK_RED;
    ctxBrick.fillRect(0, 0, 16, 16);
    // mortar lines (black)
    ctxBrick.fillStyle = NES_COLORS.BRICK_MORTAR;
    ctxBrick.fillRect(0, 0, 16, 1);
    ctxBrick.fillRect(0, 7, 16, 2);
    ctxBrick.fillRect(0, 15, 16, 1);
    ctxBrick.fillRect(7, 1, 1, 6);
    ctxBrick.fillRect(3, 9, 1, 6);
    ctxBrick.fillRect(11, 9, 1, 6);
    // brick highlights
    ctxBrick.fillStyle = NES_COLORS.BRICK_HIGHLIGHT;
    ctxBrick.fillRect(0, 1, 7, 1);
    ctxBrick.fillRect(8, 1, 8, 1);
    ctxBrick.fillRect(0, 9, 3, 1);
    ctxBrick.fillRect(4, 9, 7, 1);
    ctxBrick.fillRect(12, 9, 4, 1);
    this.tileBrick = cBrick;

    // Underground Brick Tile
    const [cBrickUg, ctxBrickUg] = createOffscreen(16, 16);
    ctxBrickUg.fillStyle = '#0058b8';
    ctxBrickUg.fillRect(0, 0, 16, 16);
    ctxBrickUg.fillStyle = '#000000';
    ctxBrickUg.fillRect(0, 0, 16, 1);
    ctxBrickUg.fillRect(0, 7, 16, 2);
    ctxBrickUg.fillRect(0, 15, 16, 1);
    ctxBrickUg.fillRect(7, 1, 1, 6);
    ctxBrickUg.fillRect(3, 9, 1, 6);
    ctxBrickUg.fillRect(11, 9, 1, 6);
    ctxBrickUg.fillStyle = '#68a0fc';
    ctxBrickUg.fillRect(0, 1, 7, 1);
    ctxBrickUg.fillRect(8, 1, 8, 1);
    ctxBrickUg.fillRect(0, 9, 3, 1);
    ctxBrickUg.fillRect(4, 9, 7, 1);
    ctxBrickUg.fillRect(12, 9, 4, 1);
    this.tileBrickUnderground = cBrickUg;

    // Underwater Sea Ground Tile (Teal/Cyan Ocean Floor)
    const [cSeaGround, ctxSeaGround] = createOffscreen(16, 16);
    ctxSeaGround.fillStyle = '#007898';
    ctxSeaGround.fillRect(0, 0, 16, 16);
    ctxSeaGround.fillStyle = '#60d8f8';
    ctxSeaGround.fillRect(0, 0, 16, 2);
    ctxSeaGround.fillRect(0, 0, 2, 16);
    ctxSeaGround.fillStyle = '#003050';
    ctxSeaGround.fillRect(0, 14, 16, 2);
    ctxSeaGround.fillRect(14, 0, 2, 16);
    ctxSeaGround.fillRect(4, 5, 3, 3);
    ctxSeaGround.fillRect(10, 9, 3, 3);
    this.tileSeaGround = cSeaGround;

    // Underwater Coral Block Tile (Classic Pink/Magenta NES Coral)
    const coralPalette = {
      '.': '#d82878',
      'L': '#fc88b8',
      'W': '#ffd8ec',
      'D': '#700838',
    };
    const coralPattern = [
      'DDDDDDDDDDDDDDDD',
      'DLLLLW..LLLLW..D',
      'DL..W..DL..W..DD',
      'D..DD..D..DD..LD',
      'DLLL..DDLLL..LLD',
      'DW..LLLL..W..LWD',
      'D..DD..W..DD..DD',
      'DDDD..DD..DDDD.D',
      'DL..LLLL..L..WLD',
      'DL.W..LL.DL..L.D',
      'D..DD..D..DD...D',
      'DLLL..DLLLL..WLD',
      'DL.W..DL..W..L.D',
      'D..DD..D..DD..DD',
      'DDDDDDDDDDDDDDDD',
      'DDDDDDDDDDDDDDDD',
    ];
    const [cCoral, ctxCoral] = createOffscreen(16, 16);
    drawPixelGrid(ctxCoral, coralPattern, coralPalette);
    this.tileCoral = cCoral;

    // Ghost House Haunted Wooden Plank Floor (16x16)
    const [cGhostFloor, ctxGhostFloor] = createOffscreen(16, 16);
    ctxGhostFloor.fillStyle = '#382052';
    ctxGhostFloor.fillRect(0, 0, 16, 16);
    // Top wooden plank highlight
    ctxGhostFloor.fillStyle = '#604088';
    ctxGhostFloor.fillRect(0, 0, 16, 2);
    ctxGhostFloor.fillRect(0, 8, 16, 1);
    // Plank vertical dividers & dark shadow edges
    ctxGhostFloor.fillStyle = '#180c28';
    ctxGhostFloor.fillRect(0, 6, 16, 2);
    ctxGhostFloor.fillRect(0, 14, 16, 2);
    ctxGhostFloor.fillRect(7, 0, 1, 6);
    ctxGhostFloor.fillRect(15, 8, 1, 6);
    // Wood grain & nail dots
    ctxGhostFloor.fillStyle = '#241438';
    ctxGhostFloor.fillRect(2, 3, 3, 1);
    ctxGhostFloor.fillRect(10, 4, 4, 1);
    ctxGhostFloor.fillRect(3, 11, 4, 1);
    ctxGhostFloor.fillRect(11, 10, 2, 1);
    ctxGhostFloor.fillStyle = '#8868b0';
    ctxGhostFloor.fillRect(1, 3, 1, 1);
    ctxGhostFloor.fillRect(9, 3, 1, 1);
    ctxGhostFloor.fillRect(1, 11, 1, 1);
    ctxGhostFloor.fillRect(9, 11, 1, 1);
    this.tileGhostFloor = cGhostFloor;

    // Ghost House Gothic Mansion Brick (16x16)
    const [cGhostBrick, ctxGhostBrick] = createOffscreen(16, 16);
    ctxGhostBrick.fillStyle = '#48346c';
    ctxGhostBrick.fillRect(0, 0, 16, 16);
    // Mortar lines
    ctxGhostBrick.fillStyle = '#140822';
    ctxGhostBrick.fillRect(0, 0, 16, 1);
    ctxGhostBrick.fillRect(0, 7, 16, 2);
    ctxGhostBrick.fillRect(0, 15, 16, 1);
    ctxGhostBrick.fillRect(7, 1, 1, 6);
    ctxGhostBrick.fillRect(3, 9, 1, 6);
    ctxGhostBrick.fillRect(11, 9, 1, 6);
    // Highlights
    ctxGhostBrick.fillStyle = '#785ca8';
    ctxGhostBrick.fillRect(0, 1, 7, 1);
    ctxGhostBrick.fillRect(8, 1, 8, 1);
    ctxGhostBrick.fillRect(0, 9, 3, 1);
    ctxGhostBrick.fillRect(4, 9, 7, 1);
    ctxGhostBrick.fillRect(12, 9, 4, 1);
    // Subtle dark brick shade
    ctxGhostBrick.fillStyle = '#30204c';
    ctxGhostBrick.fillRect(1, 5, 5, 1);
    ctxGhostBrick.fillRect(9, 5, 6, 1);
    ctxGhostBrick.fillRect(5, 13, 5, 1);
    this.tileGhostBrick = cGhostBrick;

    // 2b. Grama (Grass Ground Top + Dirt)
    const [cGrass, ctxGrass] = createOffscreen(16, 16);
    ctxGrass.fillStyle = '#8c4c18';
    ctxGrass.fillRect(0, 0, 16, 16);
    ctxGrass.fillStyle = '#00a800';
    ctxGrass.fillRect(0, 0, 16, 5);
    ctxGrass.fillStyle = '#58d838';
    ctxGrass.fillRect(0, 0, 16, 2);
    ctxGrass.fillStyle = '#005800';
    ctxGrass.fillRect(0, 5, 16, 1);
    ctxGrass.fillRect(2, 6, 2, 1);
    ctxGrass.fillRect(8, 6, 3, 1);
    ctxGrass.fillRect(13, 6, 2, 1);
    ctxGrass.fillStyle = '#b86c2c';
    ctxGrass.fillRect(2, 8, 2, 2);
    ctxGrass.fillRect(10, 10, 3, 2);
    ctxGrass.fillStyle = '#582808';
    ctxGrass.fillRect(5, 11, 2, 2);
    ctxGrass.fillRect(13, 8, 2, 2);
    ctxGrass.fillRect(0, 15, 16, 1);
    this.tileGrassGround = cGrass;

    // 2c. Terra (Rich Dirt Block)
    const [cDirt, ctxDirt] = createOffscreen(16, 16);
    ctxDirt.fillStyle = '#8c4c18';
    ctxDirt.fillRect(0, 0, 16, 16);
    ctxDirt.fillStyle = '#b86c2c';
    ctxDirt.fillRect(2, 2, 3, 2);
    ctxDirt.fillRect(10, 4, 2, 2);
    ctxDirt.fillRect(5, 10, 3, 2);
    ctxDirt.fillStyle = '#582808';
    ctxDirt.fillRect(0, 0, 16, 1);
    ctxDirt.fillRect(7, 2, 2, 2);
    ctxDirt.fillRect(2, 7, 2, 2);
    ctxDirt.fillRect(12, 9, 2, 3);
    ctxDirt.fillRect(0, 14, 16, 2);
    this.tileDirt = cDirt;

    // 2d. Areia (Desert Sand Ground)
    const [cSand, ctxSand] = createOffscreen(16, 16);
    ctxSand.fillStyle = '#e0a040';
    ctxSand.fillRect(0, 0, 16, 16);
    ctxSand.fillStyle = '#fce088';
    ctxSand.fillRect(0, 0, 16, 3);
    ctxSand.fillRect(2, 6, 3, 1);
    ctxSand.fillRect(10, 10, 3, 1);
    ctxSand.fillStyle = '#a86818';
    ctxSand.fillRect(0, 3, 16, 1);
    ctxSand.fillRect(4, 8, 2, 2);
    ctxSand.fillRect(12, 5, 2, 2);
    ctxSand.fillRect(0, 14, 16, 2);
    this.tileSandGround = cSand;

    // 2e. Tijolo Pirâmide (Desert Sandstone Brick)
    const [cSandBrick, ctxSandBrick] = createOffscreen(16, 16);
    ctxSandBrick.fillStyle = '#d89038';
    ctxSandBrick.fillRect(0, 0, 16, 16);
    ctxSandBrick.fillStyle = '#fce098';
    ctxSandBrick.fillRect(1, 1, 6, 2);
    ctxSandBrick.fillRect(9, 1, 6, 2);
    ctxSandBrick.fillRect(1, 9, 2, 2);
    ctxSandBrick.fillRect(5, 9, 6, 2);
    ctxSandBrick.fillStyle = '#784010';
    ctxSandBrick.fillRect(0, 0, 16, 1);
    ctxSandBrick.fillRect(0, 7, 16, 2);
    ctxSandBrick.fillRect(0, 15, 16, 1);
    ctxSandBrick.fillRect(7, 1, 1, 6);
    ctxSandBrick.fillRect(3, 9, 1, 6);
    ctxSandBrick.fillRect(11, 9, 1, 6);
    this.tileSandstoneBrick = cSandBrick;

    // 2f. Neve (Snow Ground)
    const [cSnow, ctxSnow] = createOffscreen(16, 16);
    ctxSnow.fillStyle = '#4888d8';
    ctxSnow.fillRect(0, 0, 16, 16);
    ctxSnow.fillStyle = '#ffffff';
    ctxSnow.fillRect(0, 0, 16, 5);
    ctxSnow.fillStyle = '#b8e8ff';
    ctxSnow.fillRect(0, 4, 16, 2);
    ctxSnow.fillRect(2, 6, 3, 1);
    ctxSnow.fillRect(9, 6, 4, 1);
    ctxSnow.fillStyle = '#285898';
    ctxSnow.fillRect(3, 9, 3, 2);
    ctxSnow.fillRect(10, 11, 3, 2);
    ctxSnow.fillRect(0, 14, 16, 2);
    this.tileSnowGround = cSnow;

    // 2g. Gelo (Ice Block)
    const [cIce, ctxIce] = createOffscreen(16, 16);
    ctxIce.fillStyle = '#78d8ff';
    ctxIce.fillRect(0, 0, 16, 16);
    ctxIce.fillStyle = '#e0f8ff';
    ctxIce.fillRect(0, 0, 16, 2);
    ctxIce.fillRect(0, 0, 2, 16);
    ctxIce.fillRect(3, 4, 4, 2);
    ctxIce.fillRect(5, 6, 4, 2);
    ctxIce.fillRect(9, 10, 3, 2);
    ctxIce.fillStyle = '#3098d8';
    ctxIce.fillRect(0, 14, 16, 2);
    ctxIce.fillRect(14, 0, 2, 16);
    this.tileIceBlock = cIce;

    // 2h. Madeira (Wood Plank / Log)
    const [cWood, ctxWood] = createOffscreen(16, 16);
    ctxWood.fillStyle = '#9c5a20';
    ctxWood.fillRect(0, 0, 16, 16);
    ctxWood.fillStyle = '#c8803c';
    ctxWood.fillRect(0, 1, 16, 2);
    ctxWood.fillRect(0, 9, 16, 2);
    ctxWood.fillStyle = '#4c2408';
    ctxWood.fillRect(0, 0, 16, 1);
    ctxWood.fillRect(0, 7, 16, 2);
    ctxWood.fillRect(0, 15, 16, 1);
    ctxWood.fillRect(2, 4, 4, 1);
    ctxWood.fillRect(10, 12, 4, 1);
    ctxWood.fillStyle = '#e8b878';
    ctxWood.fillRect(1, 3, 1, 1);
    ctxWood.fillRect(14, 3, 1, 1);
    ctxWood.fillRect(1, 11, 1, 1);
    ctxWood.fillRect(14, 11, 1, 1);
    this.tileWoodPlank = cWood;

    // 2i. Pedra Musgo (Forest Moss Stone)
    const [cMoss, ctxMoss] = createOffscreen(16, 16);
    ctxMoss.fillStyle = '#687068';
    ctxMoss.fillRect(0, 0, 16, 16);
    ctxMoss.fillStyle = '#289838';
    ctxMoss.fillRect(0, 0, 16, 4);
    ctxMoss.fillRect(1, 4, 4, 2);
    ctxMoss.fillRect(9, 4, 5, 2);
    ctxMoss.fillStyle = '#68d850';
    ctxMoss.fillRect(0, 0, 16, 1);
    ctxMoss.fillStyle = '#384038';
    ctxMoss.fillRect(0, 14, 16, 2);
    ctxMoss.fillRect(7, 6, 1, 8);
    ctxMoss.fillRect(1, 9, 14, 1);
    this.tileMossStone = cMoss;

    // 2j. Nuvem Sólida (Cloud Block)
    const [cCloudBlk, ctxCloudBlk] = createOffscreen(16, 16);
    ctxCloudBlk.fillStyle = '#ffffff';
    ctxCloudBlk.fillRect(1, 1, 14, 14);
    ctxCloudBlk.fillStyle = '#b8dcff';
    ctxCloudBlk.fillRect(1, 11, 14, 4);
    ctxCloudBlk.fillRect(12, 3, 3, 10);
    ctxCloudBlk.fillStyle = '#2c5498';
    ctxCloudBlk.fillRect(0, 0, 16, 1);
    ctxCloudBlk.fillRect(0, 15, 16, 1);
    ctxCloudBlk.fillRect(0, 0, 1, 16);
    ctxCloudBlk.fillRect(15, 0, 1, 16);
    ctxCloudBlk.fillStyle = '#3c68b8';
    ctxCloudBlk.fillRect(5, 6, 1, 2);
    ctxCloudBlk.fillRect(10, 6, 1, 2);
    this.tileCloudBlock = cCloudBlk;

    // 2k. Rocha Vulcânica (Volcano Obsidian Brick)
    const [cObsid, ctxObsid] = createOffscreen(16, 16);
    ctxObsid.fillStyle = '#381c20';
    ctxObsid.fillRect(0, 0, 16, 16);
    ctxObsid.fillStyle = '#58282c';
    ctxObsid.fillRect(1, 1, 6, 2);
    ctxObsid.fillRect(9, 1, 6, 2);
    ctxObsid.fillRect(5, 9, 6, 2);
    ctxObsid.fillStyle = '#f85818';
    ctxObsid.fillRect(2, 5, 3, 1);
    ctxObsid.fillRect(11, 12, 3, 1);
    ctxObsid.fillStyle = '#18080a';
    ctxObsid.fillRect(0, 0, 16, 1);
    ctxObsid.fillRect(0, 7, 16, 2);
    ctxObsid.fillRect(0, 15, 16, 1);
    ctxObsid.fillRect(7, 1, 1, 6);
    ctxObsid.fillRect(3, 9, 1, 6);
    ctxObsid.fillRect(11, 9, 1, 6);
    this.tileObsidianBrick = cObsid;

    // 2l. Bloco Musical (Note Block ♪)
    const [cNote, ctxNote] = createOffscreen(16, 16);
    const notePattern = [
      'BBBBBBBBBBBBBBBB',
      'BWWWWWWWWWWWWWWB',
      'BW............DB',
      'BW....MMMMMM..DB',
      'BW....MMMMMM..DB',
      'BW....M....M..DB',
      'BW....M....M..DB',
      'BW...MM...MM..DB',
      'BW..MMM..MMM..DB',
      'BW..MMM..MMM..DB',
      'BW...M....M...DB',
      'BW............DB',
      'BW............DB',
      'BDDDDDDDDDDDDDDB',
      'BDDDDDDDDDDDDDDB',
      'BBBBBBBBBBBBBBBB',
    ];
    drawPixelGrid(ctxNote, notePattern, {
      B: '#000000',
      W: '#ffffff',
      '.': '#f8f0e0',
      D: '#b8b0d0',
      M: '#d83878',
    });
    this.tileNoteBlock = cNote;

    // 2m. Bloco Giratório SMW (Turn Block — R1.24.RV.8)
    const turnPalette = {
      B: '#000000',
      W: '#fff8b8',
      '.': '#f0b838',
      D: '#a86018',
      E: '#381800',
    };
    const [cTurn0, ctxTurn0] = createOffscreen(16, 16);
    drawPixelGrid(
      ctxTurn0,
      [
        'BBBBBBBBBBBBBBBB',
        'BWWWWWWWWWWWWWWB',
        'BW............DB',
        'BW..EE....EE..DB',
        'BW..EW....EW..DB',
        'BW..EW....EW..DB',
        'BW..EE....EE..DB',
        'BW............DB',
        'BW............DB',
        'BW............DB',
        'BW..WWWWWWWW..DB',
        'BW............DB',
        'BW............DB',
        'BWDDDDDDDDDDDDDB',
        'BDDDDDDDDDDDDDDB',
        'BBBBBBBBBBBBBBBB',
      ],
      turnPalette
    );
    this.tileTurnBlock = cTurn0;

    const [cTurn1, ctxTurn1] = createOffscreen(16, 16);
    drawPixelGrid(
      ctxTurn1,
      [
        '...BBBBBBBBBB...',
        '...BWWWWWWWWB...',
        '...BW......DB...',
        '...BW.EE.EE.B...',
        '...BW.EW.EW.B...',
        '...BW.EW.EW.B...',
        '...BW.EE.EE.B...',
        '...BW......DB...',
        '...BW......DB...',
        '...BW......DB...',
        '...BW.WWWW.DB...',
        '...BW......DB...',
        '...BW......DB...',
        '...BWDDDDDDDB...',
        '...BDDDDDDDDB...',
        '...BBBBBBBBBB...',
      ],
      turnPalette
    );

    const [cTurn2, ctxTurn2] = createOffscreen(16, 16);
    drawPixelGrid(
      ctxTurn2,
      [
        '......BBBB......',
        '......BWWB......',
        '......BWDB......',
        '......BWDB......',
        '......BWDB......',
        '......BWDB......',
        '......BWDB......',
        '......BWDB......',
        '......BWDB......',
        '......BWDB......',
        '......BWDB......',
        '......BWDB......',
        '......BWDB......',
        '......BWDB......',
        '......BDDB......',
        '......BBBB......',
      ],
      turnPalette
    );

    const [cTurn3, ctxTurn3] = createOffscreen(16, 16);
    drawPixelGrid(
      ctxTurn3,
      [
        '...BBBBBBBBBB...',
        '...BWWWWWWWWB...',
        '...BD......WB...',
        '...BD.EE.EE.B...',
        '...BD.WE.WE.B...',
        '...BD.WE.WE.B...',
        '...BD.EE.EE.B...',
        '...BD......WB...',
        '...BD......WB...',
        '...BD......WB...',
        '...BD.WWWW.WB...',
        '...BD......WB...',
        '...BD......WB...',
        '...BDDDDDDWWB...',
        '...BDDDDDDDDB...',
        '...BBBBBBBBBB...',
      ],
      turnPalette
    );

    this.tileTurnBlockSpinFrames = [cTurn0, cTurn1, cTurn2, cTurn3];

    // 2c. SMW Message Block (Caixa de Mensagem até 127 caracteres - R1.24.MG.8)
    const msgPalette = {
      'B': '#10141c',
      'W': '#ffffff',
      'C': '#f8f0d8',
      'S': '#b0bcd0',
      'D': '#687490',
      'T': '#1c2c4c',
      'G': '#f8c830',
    };
    const [cMsgBlock, ctxMsgBlock] = createOffscreen(16, 16);
    drawPixelGrid(
      ctxMsgBlock,
      [
        'BBBBBBBBBBBBBBBB',
        'BWWWWWWWWWWWWWWB',
        'BWCGGGGGGGGGGCWB',
        'BWGCCCCCCCCCCGSB',
        'BWGCTTTTTTTTCGSB',
        'BWGCCCCCCCCCCCSB',
        'BWGCTTTTTTTTCGSB',
        'BWGCCCCCCCCCCCSB',
        'BWGCTTTTTTCCCGSB',
        'BWGCCCCCCCCCCCSB',
        'BWGCCTTTTTTCCCDB',
        'BWGCCCCCCCCCCCDB',
        'BWGGGGGGGGGGGGDB',
        'BWSSSSSSSSSSSSDB',
        'BDDDDDDDDDDDDDDB',
        'BBBBBBBBBBBBBBBB',
      ],
      msgPalette
    );
    this.tileMessageBlock = cMsgBlock;

    // 3. Question Blocks (4 animation frames)
    this.tileQuestionFrames = [];
    const qPalette = {
      '.': NES_COLORS.QUESTION_BG,
      'D': NES_COLORS.QUESTION_DARK,
      'M': NES_COLORS.QUESTION_MARK,
      'L': '#fce0a8',
      'B': '#000000',
    };

    const qPattern = [
      'BBBBBBBBBBBBBBBB',
      'BLLLLLLLLLLLLLLB',
      'BL............DB',
      'BL...DDDDDD...DB',
      'BL..DD....DD..DB',
      'BL..DD....DD..DB',
      'BL........DD..DB',
      'BL......DDDD..DB',
      'BL.....DD.....DB',
      'BL.....DD.....DB',
      'BL............DB',
      'BL.....DD.....DB',
      'BL.....DD.....DB',
      'BL............DB',
      'BDDDDDDDDDDDDDDB',
      'BBBBBBBBBBBBBBBB',
    ];

    for (let f = 0; f < 4; f++) {
      const [cQ, ctxQ] = createOffscreen(16, 16);
      const bgColors = [NES_COLORS.QUESTION_BG, '#fca044', '#f89440', '#fc9838'];
      const currentPalette = { ...qPalette, '.': bgColors[f] };
      drawPixelGrid(ctxQ, qPattern, currentPalette);
      this.tileQuestionFrames.push(cQ);
    }

    // Empty Question Block (Brown)
    const [cEmpty, ctxEmpty] = createOffscreen(16, 16);
    ctxEmpty.fillStyle = NES_COLORS.QUESTION_EMPTY;
    ctxEmpty.fillRect(0, 0, 16, 16);
    ctxEmpty.fillStyle = '#482400';
    ctxEmpty.fillRect(0, 0, 16, 1);
    ctxEmpty.fillRect(0, 0, 1, 16);
    ctxEmpty.fillRect(0, 15, 16, 1);
    ctxEmpty.fillRect(15, 0, 1, 16);
    // dots in corners
    ctxEmpty.fillStyle = '#000000';
    ctxEmpty.fillRect(2, 2, 2, 2);
    ctxEmpty.fillRect(12, 2, 2, 2);
    ctxEmpty.fillRect(2, 12, 2, 2);
    ctxEmpty.fillRect(12, 12, 2, 2);
    this.tileQuestionEmpty = cEmpty;

    // 4. Hard Block (Staircase block)
    const [cHard, ctxHard] = createOffscreen(16, 16);
    ctxHard.fillStyle = NES_COLORS.HARD_BLOCK_LIGHT;
    ctxHard.fillRect(0, 0, 16, 16);
    ctxHard.fillStyle = '#000000';
    ctxHard.fillRect(0, 0, 16, 1);
    ctxHard.fillRect(0, 0, 1, 16);
    ctxHard.fillRect(1, 15, 15, 1);
    ctxHard.fillRect(15, 1, 1, 15);
    ctxHard.fillRect(2, 2, 2, 2);
    ctxHard.fillRect(12, 2, 2, 2);
    ctxHard.fillRect(2, 12, 2, 2);
    ctxHard.fillRect(12, 12, 2, 2);
    this.tileHardBlock = cHard;

    // 4a-1. Yellow [!] Block - Locked / Dotted Outline (before Switch Palace)
    const [cExclLocked, ctxExclLocked] = createOffscreen(16, 16);
    const exclLockedPattern = [
      '.YY..YY..YY..YY.',
      'Y..............Y',
      'Y..............Y',
      '.......YY.......',
      '......YYYY......',
      'Y.....YYYY.....Y',
      'Y......YY......Y',
      '.......YY.......',
      '.......YY.......',
      'Y..............Y',
      'Y..............Y',
      '.......YY.......',
      '.......YY.......',
      'Y..............Y',
      'Y..............Y',
      '.YY..YY..YY..YY.',
    ];
    drawPixelGrid(ctxExclLocked, exclLockedPattern, {
      '.': 'transparent',
      'Y': '#fde047',
    });
    this.tileExclamYellowLocked = cExclLocked;

    // 4a-2. Yellow [!] Block - Unlocked / Solid Golden Block (spawns Super Mushrooms)
    const [cExclActive, ctxExclActive] = createOffscreen(16, 16);
    const exclActivePattern = [
      'BBBBBBBBBBBBBBBB',
      'BLLLLLLLLLLLLLLB',
      'BLYYYYYYYYYYYYDB',
      'BLY..BYYYY..B.DB',
      'BLYYYYYKKYYYYYDB',
      'BLYYYYKKKKYYYYDB',
      'BLYYYYKKKKYYYYDB',
      'BLYYYYYKKYYYYYDB',
      'BLYYYYYKKYYYYYDB',
      'BLYYYYYKKYYYYYDB',
      'BLYYYYYYYYYYYYDB',
      'BLYYYYYKKYYYYYDB',
      'BLY..BYKKY..B.DB',
      'BLYYYYYYYYYYYYDB',
      'BDDDDDDDDDDDDDDB',
      'BBBBBBBBBBBBBBBB',
    ];
    drawPixelGrid(ctxExclActive, exclActivePattern, {
      'B': '#000000',
      'L': '#fef9c3',
      'Y': '#facc15',
      'D': '#ca8a04',
      'K': '#451a03',
      '.': '#eab308',
    });
    this.tileExclamYellowActive = cExclActive;

    // 4a-3. Giant Yellow Switch Palace Button (Unpressed & Pressed)
    const [cSwitch, ctxSwitch] = createOffscreen(16, 16);
    const switchPattern = [
      '...BBBBBBBBBB...',
      '..BLLLLLLLLLLB..',
      '.BLYYYYYYYYYYDB.',
      '.BLYYYKKKKYYYDB.',
      '.BLYYYKKKKYYYDB.',
      '.BLYYYYKKYYYYDB.',
      '.BLYYYYKKYYYYDB.',
      '.BLYYYYYYYYYYDB.',
      '.BLYYYYKKYYYYDB.',
      '.BLYYYYKKYYYYDB.',
      '.BDDDDDDDDDDDDB.',
      'BBBBBBBBBBBBBBBB',
      'BGGGGGGGGGGGGGGD',
      'BGGGGGGGGGGGGGGD',
      'BDDDDDDDDDDDDDDD',
      'BBBBBBBBBBBBBBBB',
    ];
    drawPixelGrid(ctxSwitch, switchPattern, {
      '.': 'transparent',
      'B': '#000000',
      'L': '#fef08a',
      'Y': '#facc15',
      'D': '#a16207',
      'K': '#451a03',
      'G': '#78716c',
    });
    this.tileYellowSwitch = cSwitch;

    const [cSwitchPressed, ctxSwitchPressed] = createOffscreen(16, 16);
    const switchPressedPattern = [
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '..BBBBBBBBBBBB..',
      '.BLYYYYYYYYYYDB.',
      'BBBBBBBBBBBBBBBB',
      'BGGGGGGGGGGGGGGD',
      'BGGGGGGGGGGGGGGD',
      'BDDDDDDDDDDDDDDD',
      'BBBBBBBBBBBBBBBB',
    ];
    drawPixelGrid(ctxSwitchPressed, switchPressedPattern, {
      '.': 'transparent',
      'B': '#000000',
      'L': '#fef08a',
      'Y': '#eab308',
      'D': '#854d0e',
      'G': '#78716c',
    });
    this.tileYellowSwitchPressed = cSwitchPressed;

    // 4a-4. Colored SMW [!] Blocks & Switch Palace Buttons (Green, Red, Pink, Blue)
    const buildColoredSwitchSet = (pal: {
      outline: string;
      light: string;
      mid: string;
      dark: string;
      dot: string;
      ink: string;
      switchLight: string;
      switchDark: string;
      switchPressedMid: string;
      switchPressedDark: string;
    }) => {
      const [cLocked, ctxLocked] = createOffscreen(16, 16);
      drawPixelGrid(ctxLocked, exclLockedPattern, {
        '.': 'transparent',
        'Y': pal.outline,
      });

      const [cActive, ctxActive] = createOffscreen(16, 16);
      drawPixelGrid(ctxActive, exclActivePattern, {
        'B': '#000000',
        'L': pal.light,
        'Y': pal.mid,
        'D': pal.dark,
        'K': pal.ink,
        '.': pal.dot,
      });

      const [cSw, ctxSw] = createOffscreen(16, 16);
      drawPixelGrid(ctxSw, switchPattern, {
        '.': 'transparent',
        'B': '#000000',
        'L': pal.switchLight,
        'Y': pal.mid,
        'D': pal.switchDark,
        'K': pal.ink,
        'G': '#78716c',
      });

      const [cSwPressed, ctxSwPressed] = createOffscreen(16, 16);
      drawPixelGrid(ctxSwPressed, switchPressedPattern, {
        '.': 'transparent',
        'B': '#000000',
        'L': pal.switchLight,
        'Y': pal.switchPressedMid,
        'D': pal.switchPressedDark,
        'G': '#78716c',
      });

      return { cLocked, cActive, cSw, cSwPressed };
    };

    const greenSet = buildColoredSwitchSet({
      outline: '#4ade80',
      light: '#dcfce7',
      mid: '#22c55e',
      dark: '#15803d',
      dot: '#16a34a',
      ink: '#052e16',
      switchLight: '#bbf7d0',
      switchDark: '#166534',
      switchPressedMid: '#16a34a',
      switchPressedDark: '#14532d',
    });
    this.tileExclamGreenLocked = greenSet.cLocked;
    this.tileExclamGreenActive = greenSet.cActive;
    this.tileGreenSwitch = greenSet.cSw;
    this.tileGreenSwitchPressed = greenSet.cSwPressed;

    const redSet = buildColoredSwitchSet({
      outline: '#f87171',
      light: '#fee2e2',
      mid: '#ef4444',
      dark: '#b91c1c',
      dot: '#dc2626',
      ink: '#450a0a',
      switchLight: '#fecaca',
      switchDark: '#991b1b',
      switchPressedMid: '#dc2626',
      switchPressedDark: '#7f1d1d',
    });
    this.tileExclamRedLocked = redSet.cLocked;
    this.tileExclamRedActive = redSet.cActive;
    this.tileRedSwitch = redSet.cSw;
    this.tileRedSwitchPressed = redSet.cSwPressed;

    const pinkSet = buildColoredSwitchSet({
      outline: '#f472b6',
      light: '#fce7f3',
      mid: '#ec4899',
      dark: '#be185d',
      dot: '#db2777',
      ink: '#500724',
      switchLight: '#fbcfe8',
      switchDark: '#9d174d',
      switchPressedMid: '#db2777',
      switchPressedDark: '#831843',
    });
    this.tileExclamPinkLocked = pinkSet.cLocked;
    this.tileExclamPinkActive = pinkSet.cActive;
    this.tilePinkSwitch = pinkSet.cSw;
    this.tilePinkSwitchPressed = pinkSet.cSwPressed;

    const blueSet = buildColoredSwitchSet({
      outline: '#60a5fa',
      light: '#dbeafe',
      mid: '#3b82f6',
      dark: '#1d4ed8',
      dot: '#2563eb',
      ink: '#172554',
      switchLight: '#bfdbfe',
      switchDark: '#1e40af',
      switchPressedMid: '#2563eb',
      switchPressedDark: '#1e3a8a',
    });
    this.tileExclamBlueLocked = blueSet.cLocked;
    this.tileExclamBlueActive = blueSet.cActive;
    this.tileBlueSwitch = blueSet.cSw;
    this.tileBlueSwitchPressed = blueSet.cSwPressed;

    // 4b. Castle Lava (2 animated 16x16 frames)
    this.tileLavaFrames = [];
    for (let f = 0; f < 2; f++) {
      const [cLava, ctxLava] = createOffscreen(16, 16);
      ctxLava.fillStyle = '#c81c00';
      ctxLava.fillRect(0, 0, 16, 16);
      // Glowing bright molten wave crest
      ctxLava.fillStyle = '#fc7438';
      for (let wx = 0; wx < 16; wx += 4) {
        const crestY = ((wx / 4 + f) % 2 === 0) ? 1 : 3;
        ctxLava.fillRect(wx, crestY, 4, 4);
      }
      ctxLava.fillStyle = '#fce078';
      ctxLava.fillRect(f === 0 ? 2 : 8, 2, 4, 2);
      ctxLava.fillRect(f === 0 ? 10 : 0, 4, 3, 1);
      ctxLava.fillStyle = '#ff9838';
      ctxLava.fillRect(f === 0 ? 4 : 10, 9, 4, 2);
      ctxLava.fillRect(f === 0 ? 11 : 3, 12, 3, 2);
      this.tileLavaFrames.push(cLava);
    }

    // 4c. Castle Bridge (16x16)
    const [cBridge, ctxBridge] = createOffscreen(16, 16);
    ctxBridge.fillStyle = '#502800';
    ctxBridge.fillRect(0, 2, 16, 6);
    ctxBridge.fillStyle = '#c86810';
    ctxBridge.fillRect(0, 0, 16, 3);
    ctxBridge.fillStyle = '#fcb040';
    ctxBridge.fillRect(1, 0, 6, 1);
    ctxBridge.fillRect(9, 0, 6, 1);
    // Plank dividers & chain supports
    ctxBridge.fillStyle = '#000000';
    ctxBridge.fillRect(7, 0, 2, 8);
    ctxBridge.fillRect(15, 0, 1, 8);
    ctxBridge.fillStyle = '#bcbcbc';
    ctxBridge.fillRect(3, 8, 2, 4);
    ctxBridge.fillRect(11, 8, 2, 4);
    this.tileBridge = cBridge;

    // 4d. Castle Axe (2 animated 16x16 frames)
    this.tileAxeFrames = [];
    const axePalette0 = {
      '.': 'transparent',
      'K': '#000000',
      'Y': '#fce078',
      'O': '#fc9838',
      'W': '#ffffff',
      'B': '#a85800',
    };
    const axePalette1 = {
      ...axePalette0,
      'Y': '#ffffff',
      'O': '#fce078',
    };
    const axePattern = [
      '......KKKK......',
      '....KKYYYYKK....',
      '...KWWYYYYYYK...',
      '..KWWYYYYYOOOK..',
      '..KWWYYYYOOOOK..',
      '..KWWYYYYOOOBK..',
      '...KYYYYYYBBBK..',
      '....KKKKKBBBBK..',
      '.......KBBBBK...',
      '.......KBBBBK...',
      '.......KBBBBK...',
      '.......KBBBBK...',
      '.......KBBBBK...',
      '.......KBBBBK...',
      '.......KKKKKK...',
      '................',
    ];
    [axePalette0, axePalette1].forEach(pal => {
      const [cAxe, ctxAxe] = createOffscreen(16, 16);
      drawPixelGrid(ctxAxe, axePattern, pal);
      this.tileAxeFrames.push(cAxe);
    });

    // 5. Pipes (Green Overworld)
    // Top-Left (16x16)
    const [cPTL, ctxPTL] = createOffscreen(16, 16);
    ctxPTL.fillStyle = NES_COLORS.PIPE_GREEN;
    ctxPTL.fillRect(0, 0, 16, 16);
    ctxPTL.fillStyle = NES_COLORS.BLACK;
    ctxPTL.fillRect(0, 0, 16, 2); // top edge
    ctxPTL.fillRect(0, 0, 2, 16); // left lip
    ctxPTL.fillRect(0, 14, 16, 2); // bottom lip rim
    ctxPTL.fillStyle = NES_COLORS.PIPE_LIGHT;
    ctxPTL.fillRect(3, 2, 4, 12); // vertical highlight
    ctxPTL.fillStyle = NES_COLORS.PIPE_DARK;
    ctxPTL.fillRect(13, 2, 3, 12);
    this.pipeTopLeft = cPTL;

    // Top-Right (16x16)
    const [cPTR, ctxPTR] = createOffscreen(16, 16);
    ctxPTR.fillStyle = NES_COLORS.PIPE_GREEN;
    ctxPTR.fillRect(0, 0, 16, 16);
    ctxPTR.fillStyle = NES_COLORS.BLACK;
    ctxPTR.fillRect(0, 0, 16, 2);
    ctxPTR.fillRect(14, 0, 2, 16); // right lip
    ctxPTR.fillRect(0, 14, 16, 2);
    ctxPTR.fillStyle = NES_COLORS.PIPE_DARK;
    ctxPTR.fillRect(0, 2, 3, 12);
    ctxPTR.fillRect(10, 2, 4, 12);
    this.pipeTopRight = cPTR;

    // Body-Left (16x16)
    const [cPBL, ctxPBL] = createOffscreen(16, 16);
    ctxPBL.fillStyle = NES_COLORS.PIPE_GREEN;
    ctxPBL.fillRect(0, 0, 16, 16);
    ctxPBL.fillStyle = NES_COLORS.BLACK;
    ctxPBL.fillRect(2, 0, 2, 16); // body left border indented 2px
    ctxPBL.fillStyle = NES_COLORS.PIPE_LIGHT;
    ctxPBL.fillRect(5, 0, 4, 16);
    ctxPBL.fillStyle = NES_COLORS.PIPE_DARK;
    ctxPBL.fillRect(13, 0, 3, 16);
    this.pipeBodyLeft = cPBL;

    // Body-Right (16x16)
    const [cPBR, ctxPBR] = createOffscreen(16, 16);
    ctxPBR.fillStyle = NES_COLORS.PIPE_GREEN;
    ctxPBR.fillRect(0, 0, 16, 16);
    ctxPBR.fillStyle = NES_COLORS.BLACK;
    ctxPBR.fillRect(12, 0, 2, 16); // body right border indented 2px
    ctxPBR.fillStyle = NES_COLORS.PIPE_DARK;
    ctxPBR.fillRect(0, 0, 3, 16);
    ctxPBR.fillRect(9, 0, 3, 16);
    this.pipeBodyRight = cPBR;

    // Horizontal Pipe Top (16x16, opening faces left)
    const [cPHT, ctxPHT] = createOffscreen(16, 16);
    ctxPHT.fillStyle = NES_COLORS.PIPE_GREEN;
    ctxPHT.fillRect(0, 0, 16, 16);
    ctxPHT.fillStyle = NES_COLORS.BLACK;
    ctxPHT.fillRect(0, 0, 16, 2); // top rim
    ctxPHT.fillRect(0, 0, 2, 16); // left mouth
    ctxPHT.fillRect(14, 0, 2, 16); // lip divider
    ctxPHT.fillStyle = NES_COLORS.PIPE_LIGHT;
    ctxPHT.fillRect(2, 4, 12, 4); // horizontal highlight
    ctxPHT.fillStyle = NES_COLORS.PIPE_DARK;
    ctxPHT.fillRect(2, 13, 12, 3);
    this.pipeHorizTop = cPHT;

    // Horizontal Pipe Bottom (16x16, opening faces left)
    const [cPHB, ctxPHB] = createOffscreen(16, 16);
    ctxPHB.fillStyle = NES_COLORS.PIPE_GREEN;
    ctxPHB.fillRect(0, 0, 16, 16);
    ctxPHB.fillStyle = NES_COLORS.BLACK;
    ctxPHB.fillRect(0, 14, 16, 2); // bottom rim
    ctxPHB.fillRect(0, 0, 2, 16); // left mouth
    ctxPHB.fillRect(14, 0, 2, 16); // lip divider
    ctxPHB.fillStyle = NES_COLORS.PIPE_DARK;
    ctxPHB.fillRect(2, 0, 12, 4);
    ctxPHB.fillRect(2, 10, 12, 4);
    this.pipeHorizBottom = cPHB;

    // Right-facing Horizontal Pipe Top & Bottom (opening faces right)
    const [cPHRT, ctxPHRT] = createOffscreen(16, 16);
    ctxPHRT.save();
    ctxPHRT.translate(16, 0);
    ctxPHRT.scale(-1, 1);
    ctxPHRT.drawImage(cPHT, 0, 0);
    ctxPHRT.restore();
    this.pipeHorizRightTop = cPHRT;

    const [cPHRB, ctxPHRB] = createOffscreen(16, 16);
    ctxPHRB.save();
    ctxPHRB.translate(16, 0);
    ctxPHRB.scale(-1, 1);
    ctxPHRB.drawImage(cPHB, 0, 0);
    ctxPHRB.restore();
    this.pipeHorizRightBottom = cPHRB;
  }

  private generateItems() {
    // 1. Super Mushroom (16x16)
    const mushroomPalette = {
      '.': 'transparent',
      'R': '#d82800',
      'W': '#ffffff',
      'S': '#fc9838',
      'B': '#000000',
    };

    const mushroomPattern = [
      '.....BBBBBB.....',
      '...BBRRRRRRBB...',
      '..BRRRWWWRRRRB..',
      '.BRRWWWWWWWRRRB.',
      '.BRWWWRRRWWWRRB.',
      'BRWWWRRRRRWWWRRB',
      'BRWWWRRRRRWWWRRB',
      'BRRWWWRRRWWWRRRB',
      'BRRRWWWWWWWRRRRB',
      '.BBRRRWWWRRRRBB.',
      '...BSSSSSSSSB...',
      '..BSSBSSSSBSSB..',
      '..BSSBSSSSBSSB..',
      '..BSSSSSSSSSSB..',
      '...BSSSSSSSSB...',
      '....BBBBBBBB....',
    ];

    const [cM, ctxM] = createOffscreen(16, 16);
    drawPixelGrid(ctxM, mushroomPattern, mushroomPalette);
    this.itemMushroomSuper = cM;

    // 1-UP Mushroom (Green)
    const oneUpPalette = {
      ...mushroomPalette,
      'R': NES_COLORS.LUIGI_GREEN,
    };
    const [c1Up, ctx1Up] = createOffscreen(16, 16);
    drawPixelGrid(ctx1Up, mushroomPattern, oneUpPalette);
    this.itemMushroom1Up = c1Up;

    // 2. Fire Flower (16x16 animated frames)
    const flowerPatterns = [
      ['#d82800', '#fc9838', '#ffffff'],
      ['#fc9838', '#ffffff', '#d82800'],
      ['#ffffff', '#d82800', '#fc9838'],
      ['#fc9838', '#ffffff', '#d82800'],
    ];

    this.itemFireFlowerFrames = [];
    for (const [cOuter, cMid, cInner] of flowerPatterns) {
      const [cF, ctxF] = createOffscreen(16, 16);
      const fPalette = {
        '.': 'transparent',
        'O': cOuter,
        'M': cMid,
        'I': cInner,
        'B': '#000000',
        'G': '#00a800',
      };
      const fPattern = [
        '.....OOOOOO.....',
        '...OOMMMMMMOO...',
        '..OOMMIIIIMMOO..',
        '.OOMIIMBBMIIMOO.',
        '.OOMIMBBBBMIMOO.',
        'OOMIIIBBBBMIIIOO',
        'OOMIIIBBBBMIIIOO',
        '.OOMIMBBBBMIMOO.',
        '.OOMIIMBBMIIMOO.',
        '..OOMMIIIIMMOO..',
        '...OOMMMMMMOO...',
        '.....OOOOOO.....',
        '......GGGG......',
        '....GGGGGGGG....',
        '...GG..GG..GG...',
        '.......GG.......',
      ];
      drawPixelGrid(ctxF, fPattern, fPalette);
      this.itemFireFlowerFrames.push(cF);
    }

    // 3. Coins (4 animated rotating frames)
    this.itemCoinFrames = [];
    const coinPatterns = [
      // Frame 1: Full
      [
        '.....BBBBBB.....',
        '...BBYYYYYYBB...',
        '..BYYWWWWWWYYB..',
        '.BYWWYYYYYYWWYB.',
        '.BYWYYBBYYYYWYB.',
        'BYWYYYBBBYYYYWYB',
        'BYWYYYBBBYYYYWYB',
        'BYWYYYBBBYYYYWYB',
        'BYWYYYBBBYYYYWYB',
        'BYWYYYBBBYYYYWYB',
        '.BYWYYBBYYYYWYB.',
        '.BYWWYYYYYYWWYB.',
        '..BYYWWWWWWYYB..',
        '...BBYYYYYYBB...',
        '.....BBBBBB.....',
        '................',
      ],
      // Frame 2: Narrow 1
      [
        '......BBBB......',
        '....BBYYYYBB....',
        '...BYYWWWWYYB...',
        '..BYWWYYYYWWYB..',
        '..BYWYBBYYWYB...',
        '..BYWYBBBYWYB...',
        '..BYWYBBBYWYB...',
        '..BYWYBBBYWYB...',
        '..BYWYBBBYWYB...',
        '..BYWYBBBYWYB...',
        '..BYWYBBYYWYB...',
        '..BYWWYYYYWWYB..',
        '...BYYWWWWYYB...',
        '....BBYYYYBB....',
        '......BBBB......',
        '................',
      ],
      // Frame 3: Thin edge
      [
        '.......BB.......',
        '.....BBYYBB.....',
        '....BYYYYYYB....',
        '...BYWWWWWWYB...',
        '...BYWWWWWWYB...',
        '...BYWBYYBWYB...',
        '...BYWBYYBWYB...',
        '...BYWBYYBWYB...',
        '...BYWBYYBWYB...',
        '...BYWBYYBWYB...',
        '...BYWWWWWWYB...',
        '...BYWWWWWWYB...',
        '....BYYYYYYB....',
        '.....BBYYBB.....',
        '.......BB.......',
        '................',
      ],
      // Frame 4: Line
      [
        '.......BB.......',
        '......BYYB......',
        '......BYYB......',
        '......BYYB......',
        '......BYYB......',
        '......BYYB......',
        '......BYYB......',
        '......BYYB......',
        '......BYYB......',
        '......BYYB......',
        '......BYYB......',
        '......BYYB......',
        '......BYYB......',
        '......BYYB......',
        '.......BB.......',
        '................',
      ],
    ];

    const coinPalette = {
      '.': 'transparent',
      'Y': NES_COLORS.COIN_GOLD,
      'W': NES_COLORS.COIN_LIGHT,
      'B': NES_COLORS.BLACK,
    };

    for (const p of coinPatterns) {
      const [cCoin, ctxCoin] = createOffscreen(16, 16);
      drawPixelGrid(ctxCoin, p, coinPalette);
      this.itemCoinFrames.push(cCoin);
    }

    // 4. Super Leaf (Tanooki Leaf)
    const leafPalette = {
      '.': 'transparent',
      'L': '#c86800', // Leaf chestnut orange
      'H': '#f8b800', // Leaf highlight
      'D': '#602800', // Vein and stem
      'B': '#000000', // Outline
      'E': '#883800', // Ear
    };
    const leafPattern = [
      '.....BB...BB....',
      '....BEEB.BEEB...',
      '...BEHHEBBEHHEB.',
      '..BEHHHLLLLHHHEB',
      '..BLLLLLLLLLLLLB',
      '.BHLLLLDDLLLLLLH',
      '.BLLLLLDDLLLLLLB',
      '.BLLLLLDDLLLLLLB',
      '.BHLLLLDDLLLLLH.',
      '..BLLLLDDLLLLLB.',
      '..BHLLLDDLLLLHB.',
      '...BLLLDDLLLLB..',
      '....BLLDDLLLB...',
      '.....BLDDLLB....',
      '......BDDBB.....',
      '.......DB.......',
    ];
    const [cLeaf, ctxLeaf] = createOffscreen(16, 16);
    drawPixelGrid(ctxLeaf, leafPattern, leafPalette);
    this.itemSuperLeaf = cLeaf;

    // 5. Femboy Power-Up (Cute Pink Pastel Ribbon Bow)
    const femboyItemPalette = {
      '.': 'transparent',
      'B': '#000000',
      'P': '#ff5cb8',
      'L': '#ffb8e6',
      'W': '#ffffff',
      'D': '#b0186c',
    };
    const femboyItemPattern = [
      '................',
      '..BBBB....BBBB..',
      '.BPLWWB..BWWLPB.',
      'BPPLLWWBBWWLLPPB',
      'BPLLLPWWWWPLLLPB',
      'BPPLPPWDDWPPPLPB',
      '.BPPPBDDDDPBPPB.',
      '..BBBBPDDPBBBB..',
      '....BPPBBPPB....',
      '...BPLPB.BPLPB..',
      '..BPLPB...BPLPB.',
      '..BPPB.....BPPB.',
      '...BB.......BB..',
      '................',
      '................',
      '................',
    ];
    const [cFemboy, ctxFemboy] = createOffscreen(16, 16);
    drawPixelGrid(ctxFemboy, femboyItemPattern, femboyItemPalette);
    this.itemFemboy = cFemboy;

    // 6. Cape Feather ("Pena" - Super Mario World Golden Feather)
    const featherPalette = {
      '.': 'transparent',
      'B': '#000000',
      'Y': '#f8d800',
      'W': '#ffffff',
      'O': '#e88800',
    };
    const featherPattern = [
      '..........BBBB..',
      '........BBWWWWB.',
      '.......BWWYYYYB.',
      '......BWYYYYYYB.',
      '.....BWWYYYYYOB.',
      '....BWWYYYYYOOB.',
      '...BWWYYYYYOOB..',
      '...BWYYYYYOOB...',
      '..BWWYYYYOOB....',
      '..BWYYYYOOB.....',
      '..BYYYOOB.......',
      '.BYYOOOB........',
      '.BYOOB..........',
      '.BBOB...........',
      '.BOB............',
      '..B.............',
    ];
    const [cFeather, ctxFeather] = createOffscreen(16, 16);
    drawPixelGrid(ctxFeather, featherPattern, featherPalette);
    this.itemFeather = cFeather;

    // 7. Starman (16x16 classic 5-pointed flashing invincibility star with black eyes)
    const starColorSets = [
      { outer: '#fce078', inner: '#fc9838', glint: '#ffffff' },
      { outer: '#78f858', inner: '#00a800', glint: '#ffffff' },
      { outer: '#58f8f8', inner: '#2088f8', glint: '#ffffff' },
      { outer: '#ff70b8', inner: '#d82800', glint: '#fce078' },
    ];
    const starPattern = [
      '.......BB.......',
      '......BOOB......',
      '......BOOB......',
      '.....BOOOOB.....',
      '.BBBBOOOOOOBBBB.',
      'BOOGGOOOOOOOOOB.',
      '.BOOOOBOOBOOOOB.',
      '..BOOOBOOBOOOB..',
      '...BOOOOOOOOB...',
      '...BOOOOOOOOB...',
      '..BOOOOI IOOOB..'.replace(' ', ''),
      '..BOOOBBBBOOOB..',
      '.BOOOB....BOOOB.',
      '.BOOB......BOOB.',
      '.BBB........BBB.',
      '................',
    ];
    this.itemStarFrames = [];
    for (const cs of starColorSets) {
      const [cStar, ctxStar] = createOffscreen(16, 16);
      const starPalette = {
        '.': 'transparent',
        'B': '#000000',
        'O': cs.outer,
        'I': cs.inner,
        'G': cs.glint,
      };
      drawPixelGrid(ctxStar, starPattern, starPalette);
      this.itemStarFrames.push(cStar);
    }

    // 8. SMW Golden Key (16x16 carryable key)
    const keyPalette = {
      '.': 'transparent',
      'K': '#181828',
      'G': '#f8d038',
      'L': '#fff8b8',
      'D': '#b87008',
    };
    const keyPattern = [
      '....KKKKKKKK....',
      '...KLLLLGGGGK...',
      '..KLLGGGGGGGGK..',
      '..KLLGGKKGGGGK..',
      '..KGGGGKKGGGGK..',
      '..KGGGGGGDDDDK..',
      '...KDDDDDDDDK...',
      '....KKKGGKKKK...',
      '......KGGK......',
      '......KGGKKK....',
      '......KGGLLK....',
      '......KGGK......',
      '......KGGKKKK...',
      '......KGGLLDK...',
      '......KDDKKKK...',
      '.......KK.......',
    ];
    const [cKey, ctxKey] = createOffscreen(16, 16);
    drawPixelGrid(ctxKey, keyPattern, keyPalette);
    this.itemKey = cKey;

    // 9. SMW Keyhole (16x24 golden-trimmed black keyhole emblem)
    const keyholePalette = {
      '.': 'transparent',
      'K': '#080814',
      'G': '#f8d038',
      'L': '#fff8c8',
      'D': '#985808',
    };
    const keyholePattern = [
      '.....GGGGGG.....',
      '...GGLLLLLLGG...',
      '..GLLKKKKKKLLG..',
      '.GLKKKKKKKKKKLG.',
      '.GLKKKKKKKKKKLG.',
      '.GKKKKKKKKKKKKG.',
      '.GKKKKKKKKKKKKG.',
      '.GDKKKKKKKKKKDG.',
      '..GDKKKKKKKKDG..',
      '...GDKKKKKKDG...',
      '....GDKKKKDG....',
      '....GKKKKKKG....',
      '...GKKKKKKKKG...',
      '...GKKKKKKKKG...',
      '..GKKKKKKKKKKG..',
      '..GKKKKKKKKKKG..',
      '.GKKKKKKKKKKKKG.',
      '.GKKKKKKKKKKKKG.',
      '.GKKKKKKKKKKKKG.',
      '.GDKKKKKKKKKKDG.',
      '..GDDDDDDDDDDG..',
      '...GGGGGGGGGG...',
      '................',
      '................',
    ];
    const [cKeyhole, ctxKeyhole] = createOffscreen(16, 24);
    drawPixelGrid(ctxKeyhole, keyholePattern, keyholePalette);
    this.itemKeyhole = cKeyhole;

    // 10. Portable P-Switches (Blue & Cyan, 16x16 active & pressed)
    const buildPSwitch = (capMain: string, capLight: string, capDark: string) => {
      const pPal = {
        '.': 'transparent',
        'K': '#181828',
        'M': capMain,
        'L': capLight,
        'D': capDark,
        'W': '#ffffff',
        'S': '#dce4f2',
        'G': '#647490',
      };
      const activePat = [
        '..KKKKKKKKKKKK..',
        '.KLLLLLLLLLLMMK.',
        '.KLMMMMMMMMMMDK.',
        '.KMLLWWWWMMMMDK.',
        '.KMLLWKKKWMMMDK.',
        '.KMLLWKKKWMMMDK.',
        '.KMLLWWWWMMMMDK.',
        '.KMLLWMMMMMMMDK.',
        '.KMLLWMMMMMMMDK.',
        '.KDDDDDDDDDDDDK.',
        'KKKKKKKKKKKKKKKK',
        'KSSSSSSSSSSSSGGK',
        'KSSWWWWSSSSGGGGK',
        'KSSSSSSSSGGGGGGK',
        'KGGGGGGGGGGGGGGK',
        'KKKKKKKKKKKKKKKK',
      ];
      const pressedPat = [
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '..KKKKKKKKKKKK..',
        '.KLLMMMMMMMMDDK.',
        'KKKKKKKKKKKKKKKK',
        'KSSSSSSSSGGGGGGK',
        'KGGGGGGGGGGGGGGK',
        'KKKKKKKKKKKKKKKK',
      ];
      const [cAct, ctxAct] = createOffscreen(16, 16);
      drawPixelGrid(ctxAct, activePat, pPal);
      const [cPrs, ctxPrs] = createOffscreen(16, 16);
      drawPixelGrid(ctxPrs, pressedPat, pPal);
      return [cAct, cPrs] as const;
    };

    const [pBlue, pBluePrs] = buildPSwitch('#2868f0', '#70b8ff', '#1038a8');
    this.itemPSwitchBlue = pBlue;
    this.itemPSwitchBluePressed = pBluePrs;

    const [pCyan, pCyanPrs] = buildPSwitch('#10b8d8', '#78f4ff', '#087090');
    this.itemPSwitchCyan = pCyan;
    this.itemPSwitchCyanPressed = pCyanPrs;
  }

  private generateCastle() {
    // Castle stone brick
    const [cBrick, ctxBrick] = createOffscreen(16, 16);
    ctxBrick.fillStyle = NES_COLORS.CASTLE_BRICK;
    ctxBrick.fillRect(0, 0, 16, 16);
    ctxBrick.fillStyle = NES_COLORS.CASTLE_SHADOW;
    ctxBrick.fillRect(0, 0, 16, 1);
    ctxBrick.fillRect(0, 7, 16, 1);
    ctxBrick.fillRect(7, 1, 1, 6);
    ctxBrick.fillRect(3, 8, 1, 8);
    ctxBrick.fillRect(11, 8, 1, 8);
    this.castleBrick = cBrick;

    // Castle battlement crenel
    const [cCrenel, ctxCrenel] = createOffscreen(16, 16);
    ctxCrenel.fillStyle = NES_COLORS.CASTLE_BRICK;
    ctxCrenel.fillRect(0, 8, 16, 8);
    ctxCrenel.fillRect(1, 0, 5, 8);
    ctxCrenel.fillRect(10, 0, 5, 8);
    ctxCrenel.fillStyle = NES_COLORS.CASTLE_SHADOW;
    ctxCrenel.fillRect(0, 7, 16, 1);
    ctxCrenel.fillRect(7, 8, 1, 8);
    this.castleCrenel = cCrenel;

    // Castle arched window
    const [cWin, ctxWin] = createOffscreen(16, 16);
    ctxWin.fillStyle = NES_COLORS.CASTLE_BRICK;
    ctxWin.fillRect(0, 0, 16, 16);
    ctxWin.fillStyle = NES_COLORS.CASTLE_SHADOW;
    ctxWin.fillRect(3, 2, 10, 12);
    ctxWin.fillStyle = NES_COLORS.BLACK;
    ctxWin.beginPath();
    ctxWin.arc(8, 7, 4, Math.PI, 0);
    ctxWin.fillRect(4, 7, 8, 6);
    ctxWin.fill();
    this.castleWindow = cWin;

    // Castle door
    const [cDoor, ctxDoor] = createOffscreen(16, 16);
    ctxDoor.fillStyle = NES_COLORS.CASTLE_BRICK;
    ctxDoor.fillRect(0, 0, 16, 16);
    ctxDoor.fillStyle = NES_COLORS.BLACK;
    ctxDoor.beginPath();
    ctxDoor.arc(8, 6, 6, Math.PI, 0);
    ctxDoor.fillRect(2, 6, 12, 10);
    this.castleDoor = cDoor;

    // Ghost House Haunted Door (top 16x16 + bottom 16x16)
    const [gDoorTop, ctxGDTop] = createOffscreen(16, 16);
    // Gothic stone/obsidian arch frame
    ctxGDTop.fillStyle = '#1b102c';
    ctxGDTop.fillRect(1, 0, 14, 16);
    ctxGDTop.fillStyle = '#3c255e';
    ctxGDTop.fillRect(2, 1, 12, 15);
    ctxGDTop.fillStyle = '#140a1f';
    ctxGDTop.fillRect(3, 3, 10, 13);
    // Haunted wooden door panel
    ctxGDTop.fillStyle = '#5c3118';
    ctxGDTop.fillRect(4, 4, 8, 12);
    ctxGDTop.fillStyle = '#804824';
    ctxGDTop.fillRect(5, 5, 6, 11);
    // Plank seams & upper glowing transom slit
    ctxGDTop.fillStyle = '#3a1d0c';
    ctxGDTop.fillRect(7, 5, 1, 11);
    ctxGDTop.fillRect(10, 5, 1, 11);
    ctxGDTop.fillStyle = '#1c0e06';
    ctxGDTop.fillRect(5, 6, 6, 3);
    ctxGDTop.fillStyle = '#c898ff';
    ctxGDTop.fillRect(6, 7, 1, 1);
    ctxGDTop.fillRect(9, 7, 1, 1);
    // Brass arch studs
    ctxGDTop.fillStyle = '#f8d058';
    ctxGDTop.fillRect(2, 1, 1, 1);
    ctxGDTop.fillRect(13, 1, 1, 1);
    this.ghostDoorTop = gDoorTop;

    const [gDoorBot, ctxGDBot] = createOffscreen(16, 16);
    // Outer stone jamb & threshold
    ctxGDBot.fillStyle = '#1b102c';
    ctxGDBot.fillRect(1, 0, 14, 16);
    ctxGDBot.fillStyle = '#3c255e';
    ctxGDBot.fillRect(2, 0, 12, 15);
    ctxGDBot.fillStyle = '#140a1f';
    ctxGDBot.fillRect(3, 0, 10, 15);
    // Wooden door lower planks
    ctxGDBot.fillStyle = '#5c3118';
    ctxGDBot.fillRect(4, 0, 8, 15);
    ctxGDBot.fillStyle = '#804824';
    ctxGDBot.fillRect(5, 0, 6, 14);
    ctxGDBot.fillStyle = '#3a1d0c';
    ctxGDBot.fillRect(7, 0, 1, 14);
    ctxGDBot.fillRect(10, 0, 1, 14);
    // Iron hinges & golden doorknob
    ctxGDBot.fillStyle = '#261830';
    ctxGDBot.fillRect(4, 2, 3, 2);
    ctxGDBot.fillRect(4, 10, 3, 2);
    ctxGDBot.fillStyle = '#fce078';
    ctxGDBot.fillRect(10, 5, 2, 2);
    // Stone doorstep
    ctxGDBot.fillStyle = '#52406e';
    ctxGDBot.fillRect(1, 14, 14, 2);
    this.ghostDoorBottom = gDoorBot;

    // SMW Goal Gate Cap Top (16x16 sleek metallic dome finial with golden collar)
    const [cBall, ctxBall] = createOffscreen(16, 16);
    // Top crown pin
    ctxBall.fillStyle = '#181828';
    ctxBall.fillRect(6, 1, 4, 3);
    ctxBall.fillStyle = '#fce078';
    ctxBall.fillRect(7, 2, 2, 2);
    // Dome outline
    ctxBall.fillStyle = '#181828';
    ctxBall.fillRect(4, 3, 8, 10);
    ctxBall.fillRect(3, 5, 10, 8);
    // Metallic dome body & cylindrical shading
    ctxBall.fillStyle = '#647490';
    ctxBall.fillRect(4, 4, 8, 8);
    ctxBall.fillStyle = '#dce4f2';
    ctxBall.fillRect(4, 4, 6, 8);
    ctxBall.fillRect(4, 5, 7, 6);
    // Specular highlight
    ctxBall.fillStyle = '#ffffff';
    ctxBall.fillRect(5, 5, 2, 4);
    ctxBall.fillRect(6, 4, 2, 1);
    // Golden collar ring at the base of the dome
    ctxBall.fillStyle = '#181828';
    ctxBall.fillRect(3, 12, 10, 4);
    ctxBall.fillStyle = '#c88010';
    ctxBall.fillRect(4, 13, 8, 2);
    ctxBall.fillStyle = '#f8d838';
    ctxBall.fillRect(4, 13, 6, 2);
    ctxBall.fillStyle = '#fff8c8';
    ctxBall.fillRect(5, 13, 2, 1);
    this.flagPoleTop = cBall;

    // SMW Goal Gate Post Body (16x16 shaded cylindrical pillar with subtle segment bands)
    const [cPole, ctxPole] = createOffscreen(16, 16);
    ctxPole.fillStyle = '#181828';
    ctxPole.fillRect(4, 0, 8, 16);
    ctxPole.fillStyle = '#a8b8d0';
    ctxPole.fillRect(5, 0, 1, 16);
    ctxPole.fillStyle = '#ffffff';
    ctxPole.fillRect(6, 0, 1, 16);
    ctxPole.fillStyle = '#dce4f2';
    ctxPole.fillRect(7, 0, 2, 16);
    ctxPole.fillStyle = '#8494b0';
    ctxPole.fillRect(9, 0, 1, 16);
    ctxPole.fillStyle = '#4e5c78';
    ctxPole.fillRect(10, 0, 1, 16);
    // Subtle SMW cylindrical ring seams every 4px
    for (let sy = 0; sy < 16; sy += 4) {
      ctxPole.fillStyle = '#9aaac4';
      ctxPole.fillRect(5, sy, 4, 1);
      ctxPole.fillStyle = '#3c4862';
      ctxPole.fillRect(9, sy, 2, 1);
    }
    this.flagPoleBody = cPole;

    // SMW Goal Gate Moving Tape / Ribbon Icon (16x16)
    const [cFlag, ctxFlag] = createOffscreen(16, 16);
    ctxFlag.fillStyle = '#181828';
    ctxFlag.fillRect(0, 4, 16, 8);
    ctxFlag.fillStyle = '#f8d038';
    ctxFlag.fillRect(1, 5, 14, 6);
    // White & gold checkered tape stripe
    for (let sx = 1; sx < 15; sx += 2) {
      ctxFlag.fillStyle = (sx >> 1) % 2 === 0 ? '#ffffff' : '#fce078';
      ctxFlag.fillRect(sx, 6, 2, 4);
    }
    // Central star/diamond clasp
    ctxFlag.fillStyle = '#181828';
    ctxFlag.fillRect(6, 5, 4, 6);
    ctxFlag.fillStyle = '#fff8c8';
    ctxFlag.fillRect(7, 6, 2, 4);
    ctxFlag.fillStyle = '#f8a820';
    ctxFlag.fillRect(7, 7, 2, 2);
    this.flagTriangle = cFlag;

    // Toodle (Toad) 16x24 NES Pixel Art Sprite (Standing & Cheering frames facing left)
    const toodlePalette = {
      '.': 'transparent',
      'K': '#000000',
      'W': '#ffffff',
      'R': '#d82800',
      'S': NES_COLORS.MARIO_SKIN,
      'B': '#2038ec',
      'G': '#fce078',
      'F': '#a04000',
    };

    const toodleIdlePattern = [
      '....KKKKKKKK....',
      '..KKWWWWWWWWKK..',
      '.KWWWRRRRRRWWWK.',
      'KWWRRRRRRRRRRWWK',
      'KWRRRRRWWWRRRRWK',
      'KWWRRRWWWWWRRWWK',
      'KWWWWWWWWWWWWWWK',
      'KRRWWWWWWWWWWWRK',
      'KRRRWWWWWWWWWRRK',
      '.KKSSSSSSSSSSKK.',
      '..KSSKKSSKKSSK..',
      '..KSSKKSSKKSSK..',
      '..KSSSSSSSSSSK..',
      '...KKSSSSSSKK...',
      '..KBBWWWWWWBBK..',
      '.KWBBWWGGWWBBWK.',
      '.KWBBWWWWWWBBWK.',
      '.KSBBWWWWWWBBSK.',
      '..KWWWWWWWWWWK..',
      '..KWWWWWWWWWWK..',
      '...KFFF..FFFK...',
      '..KFFFF..FFFFK..',
      '..KKKKK..KKKKK..',
      '................',
    ];

    const toodleHappyPattern = [
      '....KKKKKKKK....',
      '..KKWWWWWWWWKK..',
      '.KWWWRRRRRRWWWK.',
      'KWWRRRRRRRRRRWWK',
      'KWRRRRRWWWRRRRWK',
      'KWWRRRWWWWWRRWWK',
      'KWWWWWWWWWWWWWWK',
      'KRRWWWWWWWWWWWRK',
      'KRRRWWWWWWWWWRRK',
      '.KKSSSSSSSSSSKK.',
      'KSKSSKKSSKKSSKSK',
      'KWWSSKKSSKKSSWWK',
      '.KWSSSSSSSSSSWK.',
      '..KKKSSSSSSKKK..',
      '..KBBWWWWWWBBK..',
      '..KBBWWGGWWBBK..',
      '..KBBWWWWWWBBK..',
      '..KBBWWWWWWBBK..',
      '..KWWWWWWWWWWK..',
      '..KWWWWWWWWWWK..',
      '...KFFF..FFFK...',
      '..KFFFF..FFFFK..',
      '..KKKKK..KKKKK..',
      '................',
    ];

    const [cToodle1, ctxToodle1] = createOffscreen(16, 24);
    drawPixelGrid(ctxToodle1, toodleIdlePattern, toodlePalette);
    this.toodleSprite = cToodle1;

    const [cToodle2, ctxToodle2] = createOffscreen(16, 24);
    drawPixelGrid(ctxToodle2, toodleHappyPattern, toodlePalette);
    this.toodleHappySprite = cToodle2;

    // Princesa Femboy (16x28 NES Pixel Art Sprite facing left: golden crown, pink gem, pastel dress, bow & thigh-highs)
    const princessPalette = {
      '.': 'transparent',
      'K': '#000000',
      'G': '#fce078', // Royal crown gold
      'O': '#e09000', // Crown gold shadow
      'P': '#ff4da6', // Hot pastel pink bow & dress
      'L': '#ffd6ee', // Soft blush white-pink frills & stockings
      'H': '#ffe082', // Blonde-gold flowing hair
      'S': NES_COLORS.MARIO_SKIN,
      'B': '#ff7aa8', // Rosy cheeks
      'W': '#ffffff', // Highlights
      'F': '#d82878', // Shoes
    };

    const princessIdlePattern = [
      '.....KKKKKK.....',
      '....KGGPPGGK....',
      '....KGOGGOGK....',
      '...KKHHHHHHKK...',
      '..KHHHHHHHHHHK..',
      '.KHHHHWWWWHHHHK.',
      '.KHHSSSSSSSSHHK.',
      '.KHKSSKSSKSSKHK.',
      '.KHKSSKSSKSSKHK.',
      '.KHHBSSSSSSBHHK.',
      '..KHHSSSSSSHHK..',
      '..KHHKKPPKKHHK..',
      '.KHHKPPPPPPKHHK.',
      '.KHKLLPPPPPLLHK.',
      '..KKLPPPPPPPLKK.',
      '...KPPPPPPPPPK..',
      '..KPPPPWWPPPPPK.',
      '..KPPPLLLLPPPK..',
      '.KPPPLLLLLLPPPK.',
      '.KPPWLLLLLLWPPK.',
      '.KLLLLLLLLLLLLK.',
      '..KKKKKKKKKKKK..',
      '...KLLK..KLLK...',
      '...KLLK..KLLK...',
      '...KPPK..KPPK...',
      '..KFFFK..KFFFK..',
      '..KKKKK..KKKKK..',
      '................',
    ];

    const princessHappyPattern = [
      '.....KKKKKK.....',
      '....KGGPPGGK....',
      '....KGOGGOGK....',
      '...KKHHHHHHKK...',
      '..KHHHHHHHHHHK..',
      '.KHHHHWWWWHHHHK.',
      '.KHHSSSSSSSSHHK.',
      'KSKSSSKSSKSSSKSK',
      'KSKSSSKSSKSSSKSK',
      '.KHHBSSSSSSBHHK.',
      '..KHHSSSSSSHHK..',
      '..KHHKKPPKKHHK..',
      '..KHKPPPPPPKHK..',
      '..KKLLPPPPPLKK..',
      '...KLPPPPPPPLK..',
      '...KPPPPPPPPPK..',
      '..KPPPPWWPPPPPK.',
      '..KPPPLLLLPPPK..',
      '.KPPPLLLLLLPPPK.',
      '.KPPWLLLLLLWPPK.',
      '.KLLLLLLLLLLLLK.',
      '..KKKKKKKKKKKK..',
      '...KLLK..KLLK...',
      '...KLLK..KLLK...',
      '...KPPK..KPPK...',
      '..KFFFK..KFFFK..',
      '..KKKKK..KKKKK..',
      '................',
    ];

    const [cPrin1, ctxPrin1] = createOffscreen(16, 28);
    drawPixelGrid(ctxPrin1, princessIdlePattern, princessPalette);
    this.princessFemboySprite = cPrin1;

    const [cPrin2, ctxPrin2] = createOffscreen(16, 28);
    drawPixelGrid(ctxPrin2, princessHappyPattern, princessPalette);
    this.princessFemboyHappySprite = cPrin2;
  }

  private generateParticles() {
    // Fireball (8x8)
    for (let i = 0; i < 4; i++) {
      const [cFB, ctxFB] = createOffscreen(8, 8);
      ctxFB.fillStyle = '#d82800';
      ctxFB.fillRect(1, 1, 6, 6);
      ctxFB.fillStyle = '#fce078';
      ctxFB.fillRect(2, 2, 4, 4);
      ctxFB.fillStyle = '#ffffff';
      ctxFB.fillRect(3, 3, 2, 2);
      this.fireballFrames.push(cFB);

      // Pure White Ball (8x8) for Femboy landing ability
      const [cWFB, ctxWFB] = createOffscreen(8, 8);
      ctxWFB.fillStyle = '#ffffff';
      if (i % 2 === 0) {
        ctxWFB.fillRect(2, 0, 4, 8);
        ctxWFB.fillRect(1, 1, 6, 6);
        ctxWFB.fillRect(0, 2, 8, 4);
      } else {
        ctxWFB.fillRect(2, 1, 4, 6);
        ctxWFB.fillRect(1, 2, 6, 4);
        ctxWFB.fillRect(3, 0, 2, 8);
        ctxWFB.fillRect(0, 3, 8, 2);
      }
      this.whiteFireballFrames.push(cWFB);
    }

    // Bowser Horizontal Fire Breath (16x8, facing left)
    this.bowserFireFrames = [];
    for (let i = 0; i < 2; i++) {
      const [cBF, ctxBF] = createOffscreen(16, 8);
      ctxBF.fillStyle = '#d82800';
      ctxBF.fillRect(0, 2, 16, 4);
      ctxBF.fillRect(3, 1, 10, 6);
      ctxBF.fillStyle = '#fc9838';
      ctxBF.fillRect(2, 2, 11, 4);
      ctxBF.fillStyle = i === 0 ? '#fce078' : '#ffffff';
      ctxBF.fillRect(3, 3, 6, 2);
      ctxBF.fillStyle = '#ffffff';
      ctxBF.fillRect(2, 3, 2, 2);
      this.bowserFireFrames.push(cBF);
    }

    // Brick Debris (8x8)
    const [cDebris, ctxDebris] = createOffscreen(8, 8);
    ctxDebris.fillStyle = NES_COLORS.BRICK_RED;
    ctxDebris.fillRect(0, 0, 8, 8);
    ctxDebris.fillStyle = NES_COLORS.BRICK_HIGHLIGHT;
    ctxDebris.fillRect(1, 1, 3, 3);
    ctxDebris.fillStyle = '#000000';
    ctxDebris.fillRect(6, 6, 2, 2);
    this.brickDebris = cDebris;

    // Smoke puff (8x8)
    const [cSmoke, ctxSmoke] = createOffscreen(8, 8);
    ctxSmoke.fillStyle = 'rgba(255, 255, 255, 0.8)';
    ctxSmoke.beginPath();
    ctxSmoke.arc(4, 4, 3, 0, Math.PI * 2);
    ctxSmoke.fill();
    this.smokePuff = cSmoke;
  }
}
