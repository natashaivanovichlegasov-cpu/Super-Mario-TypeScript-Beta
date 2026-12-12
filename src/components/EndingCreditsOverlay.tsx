/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CREDITS_BANNER_TEXT,
  CREDITS_CASTLE_NAME,
  CREDITS_CELEBRATION_PLAYERS,
  CREDITS_FINAL_WORD,
  CREDITS_JOURNEY_BIOMES,
  CREDITS_MONSTER_CAST,
  CREDITS_SECTIONS,
  CreditsJourneyBiome,
  CreditsPhase,
  getCreditsTiming,
  getCreditsTimingForDuration,
  resolveCreditsPhase,
} from '../game/creditsData.ts';
import { SoundEngine, type CreditsPlaybackState } from '../game/audio.ts';
import { getPrincessDisplayTitle, isFamilySafeModeEnabled } from '../game/ageRating.ts';
import { SpriteAtlas } from '../game/sprites.ts';
import type { EnemyType, LevelTheme } from '../game/types.ts';
import { tGame } from '../game/translator.ts';
import { FastForward, SkipForward, Sparkles } from 'lucide-react';

interface EndingCreditsOverlayProps {
  isOpen: boolean;
  score: number;
  coins: number;
  isFamilySafeMode?: boolean;
  onComplete: () => void;
  getPlaybackState?: () => CreditsPlaybackState | null;
}

const CANVAS_W = 512;
const CANVAS_H = 288;
const GROUND_Y = 236;

interface CreditRow {
  kind: 'header' | 'title' | 'entry' | 'spacer';
  text: string;
}

function getCreditRows(safeMode: boolean): CreditRow[] {
  const princessTitle = getPrincessDisplayTitle(safeMode);
  const rows: CreditRow[] = [
    { kind: 'header', text: 'SUPER MARIO TYPESCRIPT' },
    { kind: 'entry', text: `${princessTitle} foi resgatada!` },
    { kind: 'spacer', text: '' },
  ];
  for (const section of CREDITS_SECTIONS) {
    rows.push({ kind: 'title', text: section.title });
    for (const entry of section.entries) {
      rows.push({ kind: 'entry', text: entry });
    }
    rows.push({ kind: 'spacer', text: '' });
  }
  return rows;
}

function getBiomeGroundTile(atlas: SpriteAtlas, theme: LevelTheme): HTMLCanvasElement {
  switch (theme) {
    case 'underground':
      return atlas.tileGroundUnderground;
    case 'underwater':
      return atlas.tileSeaGround;
    case 'ghost_house':
      return atlas.tileGhostFloor;
    case 'desert':
      return atlas.tileSandGround;
    case 'snow':
      return atlas.tileSnowGround;
    case 'sky':
      return atlas.tileCloudBlock;
    case 'forest':
      return atlas.tileMossStone;
    case 'volcano':
      return atlas.tileObsidianBrick;
    case 'castle':
      return atlas.castleBrick;
    case 'night':
    case 'sunset':
    case 'star_world':
    case 'overworld':
    default:
      return atlas.tileGrassGround || atlas.tileGround;
  }
}

function getBiomeSubTile(atlas: SpriteAtlas, theme: LevelTheme): HTMLCanvasElement {
  switch (theme) {
    case 'underground':
      return atlas.tileBrickUnderground;
    case 'underwater':
      return atlas.tileSeaGround;
    case 'ghost_house':
      return atlas.tileGhostBrick;
    case 'desert':
      return atlas.tileSandstoneBrick;
    case 'snow':
      return atlas.tileIceBlock;
    case 'sky':
      return atlas.tileCloudBlock;
    case 'forest':
      return atlas.tileDirt;
    case 'volcano':
      return atlas.tileObsidianBrick;
    case 'castle':
      return atlas.castleBrick;
    default:
      return atlas.tileGround;
  }
}

function getMonsterSprite(atlas: SpriteAtlas, type: EnemyType, tick: number): HTMLCanvasElement {
  const f = tick % 2 === 0;
  switch (type) {
    case 'goomba':
      return f ? atlas.goombaWalk1 : atlas.goombaWalk2;
    case 'koopa':
      return f ? atlas.koopaWalk1 : atlas.koopaWalk2;
    case 'red_koopa':
      return f ? atlas.redKoopaWalk1 : atlas.redKoopaWalk2;
    case 'paratroopa':
      return f ? atlas.paratroopa1 : atlas.paratroopa2;
    case 'piranha':
      return f ? atlas.piranha1 : atlas.piranha2;
    case 'blooper':
      return f ? atlas.blooper1 : atlas.blooper2;
    case 'cheep_cheep':
      return f ? atlas.cheepCheep1 : atlas.cheepCheep2;
    case 'fast_cheep':
      return f ? atlas.fastCheep1 : atlas.fastCheep2;
    case 'bullet_bill':
      return atlas.bulletBill;
    case 'boo':
      return f ? atlas.booChase : atlas.booShy;
    case 'dry_bones':
      return f ? atlas.dryBonesWalk1 : atlas.dryBonesWalk2;
    case 'hammer_bro':
      return f ? atlas.hammerBroWalk1 : atlas.hammerBroWalk2;
    case 'spiny':
      return f ? atlas.spiny1 : atlas.spiny2;
    case 'buzzy_beetle':
      return f ? atlas.buzzyBeetle1 : atlas.buzzyBeetle2;
    case 'monty_mole':
      return f ? atlas.montyMole1 : atlas.montyMole2;
    case 'chargin_chuck':
      return f ? atlas.charginChuck1 : atlas.charginChuck2;
    case 'rex':
      return f ? atlas.rexTall1 : atlas.rexTall2;
    case 'thwomp':
      return f ? atlas.thwompIdle : atlas.thwompAngry;
    case 'lava_bubble':
      return f ? atlas.lavaBubble1 : atlas.lavaBubble2;
    case 'bowser':
      return f ? atlas.bowser1 : atlas.bowser2;
    case 'spike_top':
      return f ? atlas.spikeTop1 : atlas.spikeTop2;
    case 'bob_omb':
      return f ? atlas.bobOmb1 : atlas.bobOmb2;
    case 'para_goomba':
      return f ? atlas.paraGoomba1 : atlas.paraGoomba2;
    case 'swoop':
      return f ? atlas.swoopFly1 : atlas.swoopFly2;
    case 'pokey':
      return f ? atlas.pokey1 : atlas.pokey2;
    case 'lakitu':
      return f ? atlas.lakitu1 : atlas.lakitu2;
    case 'magikoopa':
      return f ? atlas.magikoopa1 : atlas.magikoopaCast;
    case 'wiggler':
      return f ? atlas.wiggler1 : atlas.wiggler2;
    case 'torpedo_ted':
      return f ? atlas.torpedoTed1 : atlas.torpedoTed2;
    case 'boom_boom':
      return f ? atlas.boomBoom1 : atlas.boomBoom2;
    case 'galoomba':
      return f ? atlas.galoomba1 : atlas.galoomba2;
    case 'chain_chomp':
      return f ? atlas.chainChomp1 : atlas.chainChomp2;
    case 'shy_guy':
      return f ? atlas.shyGuy1 : atlas.shyGuy2;
    case 'koopatrol':
      return f ? atlas.koopatrol1 : atlas.koopatrol2;
    case 'fire_bro':
      return f ? atlas.fireBro1 : atlas.fireBro2;
    case 'boomerang_bro':
      return f ? atlas.boomerangBro1 : atlas.boomerangBro2;
    case 'fuzzy':
      return f ? atlas.fuzzy1 : atlas.fuzzy2;
    case 'sumo_bro':
      return f ? atlas.sumoBro1 : atlas.sumoBro2;
    case 'urchin':
      return f ? atlas.urchin1 : atlas.urchin2;
    case 'bowser_jr':
      return f ? atlas.bowserJr1 : atlas.bowserJr2;
    default:
      return atlas.goombaWalk1;
  }
}

function drawPixelHeart(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, alpha: number) {
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.fillStyle = '#ff4f9a';
  const s = scale;
  ctx.fillRect(x - 3 * s, y - 2 * s, 2 * s, 2 * s);
  ctx.fillRect(x + 1 * s, y - 2 * s, 2 * s, 2 * s);
  ctx.fillRect(x - 4 * s, y - 1 * s, 8 * s, 2 * s);
  ctx.fillRect(x - 3 * s, y + 1 * s, 6 * s, 1 * s);
  ctx.fillRect(x - 2 * s, y + 2 * s, 4 * s, 1 * s);
  ctx.fillRect(x - 1 * s, y + 3 * s, 2 * s, 1 * s);
  ctx.fillStyle = '#ffc7e2';
  ctx.fillRect(x - 2 * s, y - 1 * s, 1 * s, 1 * s);
  ctx.restore();
}

function drawBackdropAtmosphere(
  ctx: CanvasRenderingContext2D,
  biome: CreditsJourneyBiome,
  elapsedSec: number
) {
  const skyGrad = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
  skyGrad.addColorStop(0, biome.skyTop);
  skyGrad.addColorStop(1, biome.skyBottom);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Stars / ambient particles depending on biome
  if (
    biome.theme === 'night' ||
    biome.theme === 'star_world' ||
    biome.theme === 'underground' ||
    biome.theme === 'ghost_house' ||
    biome.theme === 'castle'
  ) {
    for (let i = 0; i < 28; i++) {
      const sx = ((i * 83 + 17) % CANVAS_W);
      const sy = ((i * 41 + 11) % (GROUND_Y - 56)) + 8;
      const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(elapsedSec * 2.3 + i));
      ctx.fillStyle =
        biome.theme === 'star_world'
          ? `rgba(255, 224, 112, ${twinkle})`
          : `rgba(255, 255, 255, ${twinkle * 0.8})`;
      ctx.fillRect(sx, sy, i % 4 === 0 ? 2 : 1, i % 4 === 0 ? 2 : 1);
    }
  } else if (biome.theme === 'underwater') {
    for (let i = 0; i < 18; i++) {
      const bx = (i * 59 + Math.sin(elapsedSec + i) * 6) % CANVAS_W;
      const by = GROUND_Y - ((elapsedSec * 26 + i * 23) % (GROUND_Y - 12));
      ctx.strokeStyle = 'rgba(190, 235, 255, 0.5)';
      ctx.strokeRect(Math.round(bx), Math.round(by), 3, 3);
    }
  } else if (biome.theme === 'snow') {
    for (let i = 0; i < 32; i++) {
      const sx = (i * 47 - elapsedSec * 18 + CANVAS_W * 4) % CANVAS_W;
      const sy = (i * 29 + elapsedSec * 36) % GROUND_Y;
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillRect(Math.round(sx), Math.round(sy), 2, 2);
    }
  } else if (biome.theme === 'volcano') {
    for (let i = 0; i < 20; i++) {
      const vx = (i * 53 + Math.sin(elapsedSec * 2 + i) * 8) % CANVAS_W;
      const vy = GROUND_Y - ((elapsedSec * 34 + i * 19) % (GROUND_Y - 20));
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 160, 48, 0.75)' : 'rgba(255, 76, 32, 0.7)';
      ctx.fillRect(Math.round(vx), Math.round(vy), 2, 2);
    }
  } else {
    // Drifting retro clouds
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    for (let i = 0; i < 4; i++) {
      const cx = ((i * 155 - elapsedSec * 16) % (CANVAS_W + 90) + CANVAS_W + 90) % (CANVAS_W + 90) - 45;
      const cy = 26 + (i % 2) * 28;
      ctx.fillRect(Math.round(cx), cy, 42, 12);
      ctx.fillRect(Math.round(cx) + 8, cy - 8, 24, 10);
    }
  }

  // Parallax hills
  const scrollFar = (elapsedSec * 28) % 160;
  for (let x = -160; x < CANVAS_W + 160; x += 160) {
    const hx = Math.round(x - scrollFar);
    ctx.fillStyle = biome.hillColor;
    ctx.beginPath();
    ctx.moveTo(hx, GROUND_Y);
    ctx.lineTo(hx + 48, GROUND_Y - 56);
    ctx.lineTo(hx + 112, GROUND_Y - 56);
    ctx.lineTo(hx + 160, GROUND_Y);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = biome.hillAccent;
    ctx.fillRect(hx + 56, GROUND_Y - 56, 48, 5);
  }
}

function drawBiomeFloor(
  ctx: CanvasRenderingContext2D,
  atlas: SpriteAtlas,
  biome: CreditsJourneyBiome,
  scrollPx: number
) {
  const topTile = getBiomeGroundTile(atlas, biome.theme);
  const subTile = getBiomeSubTile(atlas, biome.theme);
  const offset = Math.floor(scrollPx) % 16;

  for (let x = -16; x < CANVAS_W + 16; x += 16) {
    const drawX = x - offset;
    ctx.drawImage(topTile, drawX, GROUND_Y, 16, 16);
    ctx.drawImage(subTile, drawX, GROUND_Y + 16, 16, 16);
    ctx.drawImage(subTile, drawX, GROUND_Y + 32, 16, 16);
    ctx.drawImage(subTile, drawX, GROUND_Y + 48, 16, 16);
  }
}

function drawEscortTrio(
  ctx: CanvasRenderingContext2D,
  atlas: SpriteAtlas,
  elapsedSec: number,
  xBase: number,
  groundY: number,
  walking: boolean
) {
  const step = Math.floor(elapsedSec * 8);
  const wazzimaSprites = [atlas.wazzimaSuperRun1, atlas.wazzimaSuperRun2, atlas.wazzimaSuperRun3];
  const wazzimaSprite = walking ? wazzimaSprites[step % wazzimaSprites.length] : atlas.wazzimaSuperIdle;
  const yoshiSprite = walking ? (step % 2 === 0 ? atlas.yoshiWalk : atlas.yoshiIdle) : atlas.yoshiIdle;
  const princessSprite =
    Math.floor(elapsedSec * 2) % 2 === 0 ? atlas.princessFemboyHappySprite : atlas.princessFemboySprite;

  const yoshiBob = walking ? Math.abs(Math.sin(elapsedSec * 8)) * 1.5 : 0;
  const yoshiX = Math.round(xBase);
  const yoshiW = 24;
  const yoshiH = 26;
  const yoshiY = Math.round(groundY - yoshiH - yoshiBob);

  // Princesa Femboy mounted cleanly on Yoshi's saddle
  const princessW = 16;
  const princessH = 28;
  const princessX = yoshiX + 2;
  const princessY = yoshiY - 19;
  ctx.drawImage(princessSprite, princessX, princessY, princessW, princessH);

  // Yoshi below/foreground of saddle
  ctx.drawImage(yoshiSprite, yoshiX, yoshiY, yoshiW, yoshiH);

  // WazzimaGiygg escorting right beside Yoshi
  const wazzimaW = 16;
  const wazzimaH = 32;
  const wazzimaX = yoshiX + 32;
  const wazzimaY = Math.round(groundY - wazzimaH - (walking ? Math.abs(Math.cos(elapsedSec * 8)) * 1 : 0));
  ctx.drawImage(wazzimaSprite, wazzimaX, wazzimaY, wazzimaW, wazzimaH);

  // Floating hearts above Princess & WazzimaGiygg
  for (let i = 0; i < 2; i++) {
    const hPhase = (elapsedSec * 0.7 + i * 0.5) % 1;
    const hx = princessX + 14 + Math.sin(elapsedSec * 3 + i * 2) * 8;
    const hy = princessY - 6 - hPhase * 24;
    drawPixelHeart(ctx, Math.round(hx), Math.round(hy), 1, 1 - hPhase * 0.75);
  }
}

function drawWikiWorldWebCastle(ctx: CanvasRenderingContext2D, atlas: SpriteAtlas, centerX: number, groundY: number) {
  const castleW = 144;
  const castleH = 112;
  const left = Math.round(centerX - castleW / 2);
  const top = Math.round(groundY - castleH);

  // Side towers
  for (let tx = 0; tx < 32; tx += 16) {
    for (let ty = top + 16; ty < groundY; ty += 16) {
      ctx.drawImage(atlas.castleBrick, left + tx, ty, 16, 16);
      ctx.drawImage(atlas.castleBrick, left + castleW - 32 + tx, ty, 16, 16);
    }
    ctx.drawImage(atlas.castleCrenel, left + tx, top, 16, 16);
    ctx.drawImage(atlas.castleCrenel, left + castleW - 32 + tx, top, 16, 16);
  }

  // Central keep
  for (let cx = left + 32; cx < left + castleW - 32; cx += 16) {
    for (let cy = top + 32; cy < groundY; cy += 16) {
      ctx.drawImage(atlas.castleBrick, cx, cy, 16, 16);
    }
    ctx.drawImage(atlas.castleCrenel, cx, top + 16, 16, 16);
  }

  // Upper turret
  for (let cx = left + 48; cx < left + castleW - 48; cx += 16) {
    ctx.drawImage(atlas.castleBrick, cx, top - 16, 16, 16);
    ctx.drawImage(atlas.castleCrenel, cx, top - 32, 16, 16);
  }

  // Windows
  ctx.drawImage(atlas.castleWindow, left + 8, top + 40, 16, 16);
  ctx.drawImage(atlas.castleWindow, left + castleW - 24, top + 40, 16, 16);
  ctx.drawImage(atlas.castleWindow, Math.round(centerX - 8), top - 12, 16, 16);

  // Main arched castle door
  ctx.drawImage(atlas.castleDoor, Math.round(centerX - 16), groundY - 40, 32, 40);

  // Golden WikiWorldWeb plaque on castle facade
  const plaqueW = 108;
  const plaqueH = 18;
  const plaqueX = Math.round(centerX - plaqueW / 2);
  const plaqueY = top + 36;
  ctx.fillStyle = '#2d1a08';
  ctx.fillRect(plaqueX - 2, plaqueY - 2, plaqueW + 4, plaqueH + 4);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(plaqueX, plaqueY, plaqueW, plaqueH);
  ctx.fillStyle = '#3b1d06';
  ctx.fillRect(plaqueX + 2, plaqueY + 2, plaqueW - 4, plaqueH - 4);
  ctx.font = 'bold 9px "Press Start 2P", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fde68a';
  ctx.fillText(CREDITS_CASTLE_NAME, centerX, plaqueY + plaqueH / 2 + 0.5);
}

function drawCelebrationCrowdAndBanner(
  ctx: CanvasRenderingContext2D,
  atlas: SpriteAtlas,
  phaseElapsedSec: number
) {
  // Varied colors and sizes of Mario-style players celebrating around the castle
  for (const p of CREDITS_CELEBRATION_PLAYERS) {
    const isSuper = p.size === 'super';
    const jumpArc = Math.max(0, Math.sin(phaseElapsedSec * 4.4 + p.jumpPhase));
    const jumping = jumpArc > 0.25;
    const baseSprite = isSuper
      ? jumping
        ? atlas.marioSuperJump
        : atlas.marioSuperIdle
      : jumping
      ? atlas.marioSmallJump
      : atlas.marioSmallIdle;
    const colored = atlas.getRecoloredMarioSprite(baseSprite, p.capOveralls, p.shirtBoots);

    const drawW = Math.round((isSuper ? 16 : 16) * p.scale);
    const drawH = Math.round((isSuper ? 32 : 16) * p.scale);
    const px = Math.round(p.xRatio * CANVAS_W - drawW / 2);
    const py = Math.round(GROUND_Y - drawH - jumpArc * 16);

    ctx.save();
    // Players on the right face left toward the castle/center
    if (p.xRatio > 0.5) {
      ctx.translate(px + drawW, py);
      ctx.scale(-1, 1);
      ctx.drawImage(colored, 0, 0, drawW, drawH);
    } else {
      ctx.drawImage(colored, px, py, drawW, drawH);
    }
    ctx.restore();
  }

  // Confetti & fireworks sparkles
  const confettiPalette = ['#facc15', '#f472b6', '#38bdf8', '#4ade80', '#fb923c', '#ffffff'];
  for (let i = 0; i < 36; i++) {
    const cx = (i * 37 + Math.sin(phaseElapsedSec * 2.5 + i) * 16 + CANVAS_W) % CANVAS_W;
    const cy = (i * 19 + phaseElapsedSec * 34) % (GROUND_Y - 8);
    ctx.fillStyle = confettiPalette[i % confettiPalette.length];
    ctx.fillRect(Math.round(cx), Math.round(cy), 3, 2);
  }

  // Giant "OBRIGADO!" banner held aloft across the top
  const bannerDrop = Math.min(1, phaseElapsedSec / 0.85);
  const bannerY = Math.round(-60 + bannerDrop * 74);
  const bannerW = 380;
  const bannerH = 54;
  const bannerX = Math.round((CANVAS_W - bannerW) / 2);

  // Banner ropes
  ctx.fillStyle = '#fde68a';
  ctx.fillRect(bannerX + 18, 0, 3, Math.max(0, bannerY));
  ctx.fillRect(bannerX + bannerW - 21, 0, 3, Math.max(0, bannerY));

  // Outer gold frame + deep crimson cloth
  ctx.fillStyle = '#78350f';
  ctx.fillRect(bannerX - 4, bannerY - 4, bannerW + 8, bannerH + 8);
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(bannerX - 2, bannerY - 2, bannerW + 4, bannerH + 4);
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(bannerX + 2, bannerY + 2, bannerW - 4, bannerH - 4);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 20px "Press Start 2P", monospace';
  const bannerLabel = tGame(CREDITS_BANNER_TEXT);
  ctx.fillStyle = '#450a0a';
  ctx.fillText(bannerLabel, CANVAS_W / 2 + 2, bannerY + 23);
  ctx.fillStyle = '#fef08a';
  ctx.fillText(bannerLabel, CANVAS_W / 2, bannerY + 21);

  ctx.font = 'bold 7px monospace';
  ctx.fillStyle = '#fde68a';
  ctx.fillText(
    `${tGame('Todos os jogadores do Castelo')} ${CREDITS_CASTLE_NAME} ${tGame('agradecem você!')}`,
    CANVAS_W / 2,
    bannerY + 42
  );
}

function drawScrollingCreditsPanel(
  ctx: CanvasRenderingContext2D,
  journeyProgress: number,
  safeMode: boolean
) {
  const creditRows = getCreditRows(safeMode);
  const panelX = 166;
  const panelY = 14;
  const panelW = CANVAS_W - panelX - 16;
  const panelH = GROUND_Y - 26;

  // High-contrast dark scrim so scrolling text is unmistakably legible on all 13 biomes
  ctx.fillStyle = 'rgba(8, 10, 20, 0.78)';
  ctx.fillRect(panelX, panelY, panelW, panelH);
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(panelX + 0.5, panelY + 0.5, panelW - 1, panelH - 1);

  ctx.save();
  ctx.beginPath();
  ctx.rect(panelX + 8, panelY + 8, panelW - 16, panelH - 16);
  ctx.clip();

  const lineHeight = 15;
  const totalTextHeight = creditRows.length * lineHeight;
  const startOffset = panelH - 20;
  const endOffset = -totalTextHeight - 12;
  const scrollTop = panelY + startOffset + (endOffset - startOffset) * journeyProgress;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const textCenterX = panelX + panelW / 2;

  for (let i = 0; i < creditRows.length; i++) {
    const row = creditRows[i];
    const ry = Math.round(scrollTop + i * lineHeight);
    if (ry < panelY - 20 || ry > panelY + panelH + 10) continue;

    if (row.kind === 'header') {
      ctx.font = 'bold 10px "Press Start 2P", monospace';
      ctx.fillStyle = '#fde047';
      ctx.fillText(tGame(row.text), textCenterX, ry);
    } else if (row.kind === 'title') {
      ctx.font = 'bold 9px monospace';
      ctx.fillStyle = '#fbbf24';
      ctx.fillText(tGame(row.text).toUpperCase(), textCenterX, ry + 1);
    } else if (row.kind === 'entry') {
      const translatedRow = tGame(row.text);
      ctx.font = '10px monospace';
      ctx.fillStyle = '#f8fafc';
      // Truncate safely only if extremely long for canvas width, else wrap-fit via smaller font
      if (ctx.measureText(translatedRow).width > panelW - 22) {
        ctx.font = '8.5px monospace';
      }
      ctx.fillText(translatedRow, textCenterX, ry + 1);
    }
  }

  ctx.restore();
}

export const EndingCreditsOverlay: React.FC<EndingCreditsOverlayProps> = ({
  isOpen,
  score,
  coins,
  isFamilySafeMode,
  onComplete,
  getPlaybackState,
}) => {
  const safeMode = isFamilySafeMode ?? isFamilySafeModeEnabled();
  const safeModeRef = useRef<boolean>(safeMode);
  safeModeRef.current = safeMode;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const atlasRef = useRef<SpriteAtlas | null>(null);
  const elapsedRef = useRef<number>(0);
  const fastForwardRef = useRef<boolean>(false);
  const didFastForwardRef = useRef<boolean>(false);
  const lastAudioElapsedRef = useRef<number | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const getPlaybackStateRef = useRef(getPlaybackState);
  getPlaybackStateRef.current = getPlaybackState;

  const [phase, setPhase] = useState<CreditsPhase>('journey');
  const [biomeLabel, setBiomeLabel] = useState<string>(CREDITS_JOURNEY_BIOMES[0].label);
  const [biomeNumber, setBiomeNumber] = useState<number>(1);
  const [monsterLabel, setMonsterLabel] = useState<string>('');
  const [isFastForward, setIsFastForward] = useState<boolean>(false);

  const handleFinish = useCallback(() => {
    fastForwardRef.current = false;
    didFastForwardRef.current = false;
    lastAudioElapsedRef.current = null;
    setIsFastForward(false);
    onCompleteRef.current();
  }, []);

  useEffect(() => {
    if (!isOpen) {
      elapsedRef.current = 0;
      fastForwardRef.current = false;
      didFastForwardRef.current = false;
      lastAudioElapsedRef.current = null;
      setIsFastForward(false);
      setPhase('journey');
      return;
    }

    if (!atlasRef.current) {
      atlasRef.current = SpriteAtlas.get();
    }
    elapsedRef.current = 0;
    didFastForwardRef.current = false;
    lastAudioElapsedRef.current = null;

    let rafId = 0;
    let lastTime = performance.now();
    let lastUiSync = 0;

    const renderFrame = (now: number) => {
      const rawDt = Math.min(0.1, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      const playback =
        getPlaybackStateRef.current?.() ?? SoundEngine.get().getCreditsPlaybackState();
      const timing =
        playback?.durationSec && playback.durationSec > 0
          ? getCreditsTimingForDuration(playback.durationSec)
          : getCreditsTiming();

      if (fastForwardRef.current) {
        didFastForwardRef.current = true;
        elapsedRef.current += rawDt * 4;
        if (playback?.isActivelyPlaying && playback.elapsedSec !== null) {
          lastAudioElapsedRef.current = playback.elapsedSec;
        }
      } else if (playback?.isActivelyPlaying && playback.elapsedSec !== null) {
        const audioElapsed = playback.elapsedSec;
        if (lastAudioElapsedRef.current === null) {
          if (!didFastForwardRef.current && elapsedRef.current < 0.75) {
            elapsedRef.current = audioElapsed;
          }
          lastAudioElapsedRef.current = audioElapsed;
        } else if (audioElapsed < lastAudioElapsedRef.current - 0.1) {
          // Audio restarted cleanly (e.g., user toggled music off/on); preserve monotonic visual progress.
          lastAudioElapsedRef.current = audioElapsed;
          elapsedRef.current += rawDt;
        } else {
          const audioDelta = Math.max(0, audioElapsed - lastAudioElapsedRef.current);
          lastAudioElapsedRef.current = audioElapsed;
          elapsedRef.current += audioDelta;
          if (!didFastForwardRef.current) {
            elapsedRef.current = Math.max(elapsedRef.current, audioElapsed);
          }
        }
      } else if (!playback?.isPaused) {
        elapsedRef.current += rawDt;
      }

      const elapsedSec = elapsedRef.current;
      const state = resolveCreditsPhase(elapsedSec, timing);

      if (now - lastUiSync > 90) {
        lastUiSync = now;
        setPhase(state.phase);
        setBiomeNumber(state.biomeIndex + 1);
        setBiomeLabel(CREDITS_JOURNEY_BIOMES[state.biomeIndex].label);
        if (state.phase === 'monsters') {
          const m = CREDITS_MONSTER_CAST[state.monsterIndex];
          setMonsterLabel(`${m.name} (${state.monsterIndex + 1}/${CREDITS_MONSTER_CAST.length})`);
        } else {
          setMonsterLabel('');
        }
      }

      const canvas = canvasRef.current;
      const atlas = atlasRef.current;
      if (canvas && atlas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.imageSmoothingEnabled = false;

          if (state.phase === 'journey') {
            const biome = CREDITS_JOURNEY_BIOMES[state.biomeIndex];
            drawBackdropAtmosphere(ctx, biome, elapsedSec);
            drawBiomeFloor(ctx, atlas, biome, elapsedSec * 72);
            drawEscortTrio(ctx, atlas, elapsedSec, 56, GROUND_Y, true);
            drawScrollingCreditsPanel(ctx, state.journeyProgress, safeModeRef.current);
          } else if (state.phase === 'castle_arrival') {
            const overworld = CREDITS_JOURNEY_BIOMES[0];
            drawBackdropAtmosphere(ctx, overworld, elapsedSec);
            drawWikiWorldWebCastle(ctx, atlas, CANVAS_W / 2, GROUND_Y);
            drawBiomeFloor(ctx, atlas, overworld, 0);
            drawEscortTrio(ctx, atlas, elapsedSec, CANVAS_W / 2 - 26, GROUND_Y, false);
            drawCelebrationCrowdAndBanner(ctx, atlas, state.phaseElapsedSec);
          } else if (state.phase === 'monsters') {
            const nightBiome = CREDITS_JOURNEY_BIOMES[9]; // night
            drawBackdropAtmosphere(ctx, nightBiome, elapsedSec);
            drawBiomeFloor(ctx, atlas, CREDITS_JOURNEY_BIOMES[12], 0); // castle floor

            const monster = CREDITS_MONSTER_CAST[state.monsterIndex];
            const sprite = getMonsterSprite(atlas, monster.type, Math.floor(elapsedSec * 5));

            // Pedestal & spotlight
            const spotlightGrad = ctx.createRadialGradient(
              CANVAS_W / 2,
              148,
              12,
              CANVAS_W / 2,
              148,
              124
            );
            spotlightGrad.addColorStop(0, 'rgba(253, 224, 71, 0.25)');
            spotlightGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
            ctx.fillStyle = spotlightGrad;
            ctx.fillRect(0, 0, CANVAS_W, GROUND_Y);

            // Header
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = 'bold 11px "Press Start 2P", monospace';
            ctx.fillStyle = '#fbbf24';
            ctx.fillText(tGame('ELENCO DE MONSTROS'), CANVAS_W / 2, 34);

            // Stone pedestal
            ctx.fillStyle = '#334155';
            ctx.fillRect(CANVAS_W / 2 - 58, GROUND_Y - 22, 116, 22);
            ctx.fillStyle = '#64748b';
            ctx.fillRect(CANVAS_W / 2 - 64, GROUND_Y - 26, 128, 6);

            // Monster sprite scaled cleanly
            const maxDim = Math.max(sprite.width, sprite.height);
            const scale = maxDim >= 28 ? 2.05 : maxDim >= 22 ? 2.35 : 2.8;
            const mw = Math.round(sprite.width * scale);
            const mh = Math.round(sprite.height * scale);
            const bounce = Math.abs(Math.sin(elapsedSec * 5.2)) * 6;
            const mx = Math.round(CANVAS_W / 2 - mw / 2);
            const my = Math.round(GROUND_Y - 26 - mh - bounce);
            ctx.drawImage(sprite, mx, my, mw, mh);

            // Nameplate
            ctx.font = 'bold 14px "Press Start 2P", monospace';
            ctx.fillStyle = '#f8fafc';
            ctx.fillText(tGame(monster.name), CANVAS_W / 2, 74);

            ctx.font = '11px monospace';
            ctx.fillStyle = '#cbd5e1';
            ctx.fillText(tGame(monster.subtitle), CANVAS_W / 2, 96);

            ctx.font = 'bold 9px monospace';
            ctx.fillStyle = '#fde68a';
            ctx.fillText(
              `${String(state.monsterIndex + 1).padStart(2, '0')} / ${CREDITS_MONSTER_CAST.length}`,
              CANVAS_W / 2,
              GROUND_Y + 26
            );
          } else {
            // Final "Fim" Screen
            const starBiome = CREDITS_JOURNEY_BIOMES[11]; // star_world
            drawBackdropAtmosphere(ctx, starBiome, elapsedSec);
            drawWikiWorldWebCastle(ctx, atlas, CANVAS_W / 2, GROUND_Y);
            drawBiomeFloor(ctx, atlas, CREDITS_JOURNEY_BIOMES[0], 0);
            drawEscortTrio(ctx, atlas, elapsedSec, CANVAS_W / 2 - 26, GROUND_Y, false);

            // Scrim banner behind "Fim"
            ctx.fillStyle = 'rgba(8, 10, 20, 0.72)';
            ctx.fillRect(CANVAS_W / 2 - 140, 26, 280, 68);
            ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
            ctx.strokeRect(CANVAS_W / 2 - 140.5, 26.5, 281, 69);

            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = 'bold 30px "Press Start 2P", monospace';
            const finalWord = tGame(CREDITS_FINAL_WORD);
            ctx.fillStyle = '#0f172a';
            ctx.fillText(finalWord, CANVAS_W / 2 + 3, 56);
            ctx.fillStyle = '#fde047';
            ctx.fillText(finalWord, CANVAS_W / 2, 53);

            ctx.font = '9px monospace';
            ctx.fillStyle = '#fbcfe8';
            ctx.fillText(
              `${tGame('Obrigado por resgatar a')} ${tGame(getPrincessDisplayTitle(safeModeRef.current))}!`,
              CANVAS_W / 2,
              82
            );
          }
        }
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowRight') {
        e.preventDefault();
        e.stopPropagation();
        if (phase === 'fim' && e.code === 'Space' && !e.repeat) {
          handleFinish();
          return;
        }
        fastForwardRef.current = true;
        setIsFastForward(true);
      } else if ((e.code === 'Enter' || e.code === 'Escape') && !e.repeat) {
        e.preventDefault();
        e.stopPropagation();
        handleFinish();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowRight') {
        e.preventDefault();
        e.stopPropagation();
        fastForwardRef.current = false;
        setIsFastForward(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('keyup', handleKeyUp, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('keyup', handleKeyUp, true);
    };
  }, [isOpen, phase, handleFinish]);

  if (!isOpen) return null;

  const sceneLabel =
    phase === 'journey'
      ? `Jornada ${biomeNumber}/${CREDITS_JOURNEY_BIOMES.length} · ${biomeLabel}`
      : phase === 'castle_arrival'
      ? `Castelo ${CREDITS_CASTLE_NAME} · ${CREDITS_BANNER_TEXT}`
      : phase === 'monsters'
      ? `Elenco · ${monsterLabel || 'Monstros'}`
      : `${CREDITS_FINAL_WORD} · ${getPrincessDisplayTitle(safeMode)} Resgatada`;

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-black/95 p-3 sm:p-6 select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Créditos Finais"
    >
      <div className="w-full max-w-4xl flex flex-col gap-3">
        {/* Top unboxed status strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs font-mono text-amber-200">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 text-pink-400 shrink-0" />
            <span className="truncate font-bold tracking-wide">{sceneLabel}</span>
          </div>
          <div className="flex items-center gap-2 text-stone-300 shrink-0">
            <span>{score.toLocaleString('pt-BR')} pts</span>
            <span className="text-stone-600">·</span>
            <span>{coins} moedas</span>
          </div>
        </div>

        {/* Pixel-art Credits Stage */}
        <div className="relative w-full aspect-video rounded-xl overflow-hidden border-2 border-amber-500/40 bg-stone-950 shadow-2xl">
          <canvas
            ref={canvasRef}
            width={CANVAS_W}
            height={CANVAS_H}
            className="w-full h-full block"
            style={{ imageRendering: 'pixelated' }}
          />
        </div>

        {/* Footer Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <p className="text-[11px] font-mono text-stone-400">
            {phase === 'fim'
              ? 'Pressione Enter, Espaço ou clique em Continuar para encerrar.'
              : 'Segure Espaço (ou o botão Acelerar) para avançar 4x · Enter para pular.'}
          </p>
          <div className="flex items-center gap-2.5 shrink-0">
            {phase !== 'fim' && (
              <button
                type="button"
                onPointerDown={() => {
                  fastForwardRef.current = true;
                  setIsFastForward(true);
                }}
                onPointerUp={() => {
                  fastForwardRef.current = false;
                  setIsFastForward(false);
                }}
                onPointerLeave={() => {
                  fastForwardRef.current = false;
                  setIsFastForward(false);
                }}
                onPointerCancel={() => {
                  fastForwardRef.current = false;
                  setIsFastForward(false);
                }}
                className={`min-h-[44px] px-4 py-2 rounded-xl border font-mono text-xs font-bold flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  isFastForward
                    ? 'bg-amber-500 text-stone-950 border-amber-300'
                    : 'bg-stone-800 hover:bg-stone-700 text-amber-200 border-stone-600'
                }`}
              >
                <FastForward className="w-4 h-4 shrink-0" />
                {isFastForward ? 'Acelerando 4x' : 'Acelerar 4x'}
              </button>
            )}
            <button
              type="button"
              onClick={handleFinish}
              className={`min-h-[44px] px-5 py-2 rounded-xl font-['Press_Start_2P',monospace] text-[11px] font-bold flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer shadow-lg transition-colors ${
                phase === 'fim'
                  ? 'bg-amber-500 hover:bg-amber-400 text-stone-950 border border-amber-200'
                  : 'bg-stone-900 hover:bg-stone-800 text-stone-100 border border-stone-600'
              }`}
            >
              <SkipForward className="w-4 h-4 shrink-0" />
              {phase === 'fim' ? 'CONTINUAR' : 'PULAR CRÉDITOS'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
