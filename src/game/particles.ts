/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { EnemyType, Item, LevelTheme, Particle } from './types.ts';
import { SpriteAtlas } from './sprites.ts';

export type EnemyDefeatKind =
  | 'default'
  | 'squash'
  | 'shell'
  | 'fire'
  | 'star'
  | 'tail'
  | 'yoshi'
  | 'boss';

export class ParticleSystem {
  public static readonly MAX_ACTIVE_PARTICLES = 250;
  public particles: Particle[] = [];
  private nextId: number = 1;

  public clear() {
    this.particles = [];
  }

  public add(particle: Omit<Particle, 'id'>): Particle {
    const created: Particle = {
      id: this.nextId++,
      ...particle,
    };
    if (this.particles.length >= ParticleSystem.MAX_ACTIVE_PARTICLES) {
      this.particles.shift();
    }
    this.particles.push(created);
    return created;
  }

  public update() {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.life++;
      p.x += p.vx;
      p.y += p.vy;

      if (p.rotation !== undefined && p.rotSpeed !== undefined) {
        p.rotation += p.rotSpeed;
      }

      if (p.type === 'debris') {
        p.vx *= 0.99;
        p.vy += p.gravity ?? 0.34;
      } else if (p.gravity !== undefined) {
        p.vy += p.gravity;
      } else if (p.type === 'brick_piece') {
        p.vy += 0.38;
      } else if (p.type === 'coin_glint') {
        p.vy += 0.08;
      } else if (p.type === 'smoke' || p.type === 'enemy_poof') {
        p.vx *= 0.94;
        p.vy *= 0.94;
      } else if (p.type === 'star_burst') {
        p.vx *= 0.93;
        p.vy *= 0.93;
      } else if (p.type === 'dust') {
        p.vx *= 0.88;
        p.vy *= 0.9;
      } else if (p.type === 'bubble') {
        p.x += Math.sin(p.life * 0.22) * 0.2;
        if (p.y <= 26) {
          p.life = p.maxLife;
        }
      } else if (p.type === 'heart') {
        p.x += Math.sin(p.life * 0.18) * 0.22;
        p.vy *= 0.985;
      }
    }

    this.particles = this.particles.filter(p => p.life < p.maxLife);
  }

  private getEnemyDebrisPalette(enemyType?: EnemyType): { primary: string; secondary: string; accent: string } {
    switch (enemyType) {
      case 'goomba':
        return { primary: '#c84c0c', secondary: '#f0a870', accent: '#602000' };
      case 'koopa':
      case 'paratroopa':
        return { primary: '#00a800', secondary: '#78f858', accent: '#f8d878' };
      case 'hammer_bro':
        return { primary: '#00a800', secondary: '#fce078', accent: '#ffffff' };
      case 'red_koopa':
        return { primary: '#d82800', secondary: '#ff7850', accent: '#f8d878' };
      case 'piranha':
        return { primary: '#d82800', secondary: '#ffffff', accent: '#00a800' };
      case 'blooper':
        return { primary: '#ffffff', secondary: '#b8e0ff', accent: '#284898' };
      case 'cheep_cheep':
      case 'fast_cheep':
        return { primary: '#d82800', secondary: '#fc9838', accent: '#fce078' };
      case 'bullet_bill':
        return { primary: '#383838', secondary: '#9090a0', accent: '#fc9838' };
      case 'bowser':
        return { primary: '#008800', secondary: '#f8d838', accent: '#d82800' };
      case 'boo':
        return { primary: '#ffffff', secondary: '#c8d0ec', accent: '#d82058' };
      case 'dry_bones':
        return { primary: '#fcfcfc', secondary: '#b8c0d8', accent: '#687090' };
      case 'spiny':
        return { primary: '#d82800', secondary: '#f86820', accent: '#fcfcfc' };
      case 'buzzy_beetle':
        return { primary: '#1c4898', secondary: '#4888e8', accent: '#f8d888' };
      case 'monty_mole':
        return { primary: '#985828', secondary: '#d88848', accent: '#fce0a8' };
      case 'chargin_chuck':
        return { primary: '#188838', secondary: '#fce060', accent: '#fcfcfc' };
      case 'rex':
        return { primary: '#7838a8', secondary: '#b868e8', accent: '#fce078' };
      case 'thwomp':
        return { primary: '#607088', secondary: '#98acc8', accent: '#384458' };
      case 'spike_top':
        return { primary: '#c82820', secondary: '#f8f8f8', accent: '#384458' };
      case 'bob_omb':
        return { primary: '#202848', secondary: '#f8b820', accent: '#ff5020' };
      case 'para_goomba':
        return { primary: '#c84c0c', secondary: '#fcfcfc', accent: '#f0a870' };
      case 'swoop':
        return { primary: '#48a848', secondary: '#a868d8', accent: '#fcfcfc' };
      case 'pokey':
        return { primary: '#f0c020', secondary: '#78d840', accent: '#fcfcfc' };
      case 'lakitu':
        return { primary: '#fcfcfc', secondary: '#28a830', accent: '#fce078' };
      case 'magikoopa':
        return { primary: '#2858c8', secondary: '#68b8ff', accent: '#f868d8' };
      case 'wiggler':
        return { primary: '#f8b818', secondary: '#d83020', accent: '#fcfcfc' };
      case 'torpedo_ted':
        return { primary: '#283048', secondary: '#d82820', accent: '#fca030' };
      case 'boom_boom':
        return { primary: '#e07828', secondary: '#fce078', accent: '#d82800' };
      case 'galoomba':
        return { primary: '#a84400', secondary: '#fc9838', accent: '#fce078' };
      case 'chain_chomp':
        return { primary: '#181828', secondary: '#7888a0', accent: '#fcfcfc' };
      case 'shy_guy':
        return { primary: '#d82800', secondary: '#fcfcfc', accent: '#284898' };
      case 'koopatrol':
        return { primary: '#485878', secondary: '#98a8c8', accent: '#f8d848' };
      case 'fire_bro':
        return { primary: '#d82800', secondary: '#fc9838', accent: '#fce078' };
      case 'boomerang_bro':
        return { primary: '#2858c8', secondary: '#78b8ff', accent: '#fcfcfc' };
      case 'fuzzy':
        return { primary: '#181828', secondary: '#586078', accent: '#fcfcfc' };
      case 'sumo_bro':
        return { primary: '#c84c0c', secondary: '#fc9838', accent: '#fce058' };
      case 'urchin':
        return { primary: '#8838b8', secondary: '#d888f8', accent: '#fcfcfc' };
      case 'bowser_jr':
        return { primary: '#28a830', secondary: '#fce078', accent: '#fcfcfc' };
      default:
        return { primary: '#fc9838', secondary: '#fffa50', accent: '#ffffff' };
    }
  }

  // --- EFFECT EMITTERS ---

  /** Classic tumbling brick shards + theme-colored flying splinters + impact ring & dust puffs */
  public emitBrickBreak(x: number, y: number, theme: LevelTheme = 'overworld') {
    const themeColors =
      theme === 'underground'
        ? { primary: '#187888', secondary: '#70d8e8', dust: '#70b8c8', ring: '#70d8e8' }
        : theme === 'castle'
        ? { primary: '#787878', secondary: '#d0d0d0', dust: '#b8b8b8', ring: '#e8e8e8' }
        : theme === 'underwater'
        ? { primary: '#e05848', secondary: '#ffb090', dust: '#98e0ff', ring: '#98e0ff' }
        : theme === 'ghost_house'
        ? { primary: '#48346c', secondary: '#8868b0', dust: '#b898e0', ring: '#c898ff' }
        : theme === 'desert'
        ? { primary: '#d89838', secondary: '#ffe090', dust: '#f4c878', ring: '#ffe8a0' }
        : theme === 'snow'
        ? { primary: '#78c8f8', secondary: '#ffffff', dust: '#d8f0ff', ring: '#ffffff' }
        : theme === 'sky'
        ? { primary: '#d8e8ff', secondary: '#ffffff', dust: '#ffffff', ring: '#a8e0ff' }
        : theme === 'forest'
        ? { primary: '#488838', secondary: '#a8d878', dust: '#98d888', ring: '#b8f098' }
        : theme === 'volcano'
        ? { primary: '#583030', secondary: '#ff7840', dust: '#ff8848', ring: '#ffa040' }
        : theme === 'night'
        ? { primary: '#203878', secondary: '#78a8f8', dust: '#98c0ff', ring: '#fce078' }
        : theme === 'sunset'
        ? { primary: '#a84828', secondary: '#f8a858', dust: '#f8b878', ring: '#ffe090' }
        : theme === 'star_world'
        ? { primary: '#4838a8', secondary: '#f8e068', dust: '#98f8ff', ring: '#ff98f8' }
        : { primary: undefined, secondary: '#f8b880', dust: '#e09060', ring: '#fff4c0' };

    // 4 main tumbling corner brick chunks
    const velocities = [
      { vx: -2.45, vy: -5.6, rot: -0.22 },
      { vx: 2.45, vy: -5.6, rot: 0.22 },
      { vx: -1.55, vy: -3.4, rot: -0.15 },
      { vx: 1.55, vy: -3.4, rot: 0.15 },
    ];

    velocities.forEach(v => {
      this.add({
        type: 'brick_piece',
        x: x + 4,
        y: y + 4,
        vx: v.vx,
        vy: v.vy,
        life: 0,
        maxLife: 48,
        rotation: 0,
        rotSpeed: v.rot,
        gravity: 0.38,
        color: themeColors.primary,
        secondaryColor: themeColors.secondary,
      });
    });

    // 10 smaller brick splinters & chips bursting outward across the screen
    const chipPalette =
      theme === 'underground'
        ? ['#187888', '#70d8e8', '#0c4858']
        : theme === 'castle'
        ? ['#787878', '#c8c8c8', '#484848']
        : theme === 'underwater'
        ? ['#e05848', '#ffb090', '#98e0ff']
        : theme === 'ghost_house'
        ? ['#48346c', '#8868b0', '#241438']
        : theme === 'desert'
        ? ['#d89838', '#ffe090', '#985c18']
        : theme === 'snow'
        ? ['#78c8f8', '#ffffff', '#4898d8']
        : theme === 'sky'
        ? ['#b8d8ff', '#ffffff', '#88b8f8']
        : theme === 'forest'
        ? ['#488838', '#a8d878', '#285820']
        : theme === 'volcano'
        ? ['#482020', '#ff6830', '#281010']
        : theme === 'night'
        ? ['#203878', '#78a8f8', '#101c40']
        : theme === 'sunset'
        ? ['#a84828', '#f8a858', '#682418']
        : theme === 'star_world'
        ? ['#4838a8', '#f8e068', '#68d8ff']
        : ['#c84c0c', '#f8b880', '#882800'];

    for (let i = 0; i < 10; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const spreadX = (1.3 + Math.random() * 2.5) * side;
      const launchY = -1.6 - Math.random() * 4.8;
      this.add({
        type: 'debris',
        x: x + 4 + (Math.random() * 8 - 4),
        y: y + 4 + (Math.random() * 8 - 4),
        vx: spreadX,
        vy: launchY,
        life: 0,
        maxLife: 42 + Math.floor(Math.random() * 18),
        size: i % 3 === 0 ? 4 : 3,
        color: chipPalette[i % chipPalette.length],
        secondaryColor: '#ffffff',
        shape: i % 2 === 0 ? 'splinter' : 'chunk',
        gravity: 0.35,
        rotation: Math.random() * Math.PI,
        rotSpeed: (Math.random() - 0.5) * 0.45,
      });
    }

    // Crisp impact shockwave ring at the shattered block center
    this.add({
      type: 'impact_ring',
      x: x + 8,
      y: y + 8,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 11,
      size: 20,
      color: themeColors.ring,
    });

    // 4 crisp corner mortar spark bursts
    for (let i = 0; i < 4; i++) {
      const angle = (Math.PI * 2 * i) / 4 + Math.PI / 4;
      this.add({
        type: 'star_burst',
        x: x + 8,
        y: y + 8,
        vx: Math.cos(angle) * 2.1,
        vy: Math.sin(angle) * 2.1 - 0.5,
        life: 0,
        maxLife: 14,
        color: i % 2 === 0 ? '#ffffff' : themeColors.secondary,
        size: 2,
        rotation: 0,
        rotSpeed: 0.22,
      });
    }

    for (let i = 0; i < 6; i++) {
      const angle = (Math.PI * 2 * i) / 6 + Math.PI / 6;
      const speed = 1.2 + (i % 2) * 0.6;
      this.add({
        type: 'dust',
        x: x + 6,
        y: y + 6,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.35,
        life: 0,
        maxLife: 18 + (i % 3) * 3,
        size: 3 + (i % 2),
        color: i % 2 === 0 ? '#f8f8f8' : themeColors.dust,
      });
    }
  }

  /** Subtle mortar dust puffs when bumping a brick without shattering it */
  public emitBrickBumpDust(x: number, y: number, theme: LevelTheme = 'overworld') {
    const dustColor =
      theme === 'underground'
        ? '#70d8e8'
        : theme === 'castle'
        ? '#c8c8c8'
        : theme === 'underwater'
        ? '#98e0ff'
        : theme === 'ghost_house'
        ? '#b898e0'
        : theme === 'desert'
        ? '#f4c878'
        : theme === 'snow'
        ? '#d8f0ff'
        : theme === 'sky'
        ? '#ffffff'
        : theme === 'forest'
        ? '#88d878'
        : theme === 'volcano'
        ? '#f87838'
        : theme === 'night'
        ? '#88b4ff'
        : theme === 'sunset'
        ? '#f8b068'
        : theme === 'star_world'
        ? '#fce878'
        : '#f8b880';

    for (let i = 0; i < 4; i++) {
      const side = i < 2 ? -1 : 1;
      this.add({
        type: 'dust',
        x: x + 8 + side * 5,
        y: y + 14,
        vx: side * (0.65 + (i % 2) * 0.45),
        vy: 0.35 + (i % 2) * 0.25,
        life: 0,
        maxLife: 12,
        size: 2 + (i % 2),
        color: i % 2 === 0 ? '#ffffff' : dustColor,
      });
    }
  }

  /** Musical sparkle puffs when bouncing off a Note Block */
  public emitNoteBlockNotes(centerX: number, topY: number) {
    const colors = ['#f84888', '#58f8f8', '#fce058', '#98f868'];
    for (let i = 0; i < 4; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      this.add({
        type: 'sparkle',
        x: centerX - 2 + side * (3 + i * 2),
        y: topY - 4,
        vx: side * (0.4 + (i % 2) * 0.3),
        vy: -1.1 - i * 0.25,
        life: 0,
        maxLife: 18,
        size: 3,
        color: colors[i % colors.length],
      });
    }
  }

  /** Glittering sparkles on coin pickup or ? block coin pop */
  public emitCoinSparkles(x: number, y: number) {
    const colors = ['#ffffff', '#fce078', '#fc9838', '#f8d838'];
    this.add({
      type: 'impact_ring',
      x: x + 8,
      y: y + 8,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 9,
      size: 13,
      color: '#fce078',
    });

    for (let i = 0; i < 8; i++) {
      const angle = (Math.PI * 2 * i) / 8 + (Math.random() * 0.35 - 0.175);
      const speed = 1.4 + Math.random() * 1.7;
      this.add({
        type: 'coin_glint',
        x: x + 6,
        y: y + 6,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.0,
        life: 0,
        maxLife: 24 + Math.floor(Math.random() * 10),
        color: colors[i % colors.length],
        size: 2 + (i % 2),
        gravity: 0.12,
      });
    }

    // Two crisp upward glints at the coin center
    for (let j = 0; j < 2; j++) {
      this.add({
        type: 'sparkle',
        x: x + 4 + j * 6,
        y: y + 3,
        vx: (j === 0 ? -0.4 : 0.4),
        vy: -1.4,
        life: 0,
        maxLife: 16,
        color: '#ffffff',
        size: 2,
      });
    }
  }

  /** Jumping dust cloud kicked up from under the player's feet */
  public emitJumpDust(centerX: number, footY: number, moveVx: number) {
    const pushBias = Math.max(-0.8, Math.min(0.8, -moveVx * 0.25));
    const puffs = [
      { ox: -5, vx: -1.1 + pushBias, vy: -0.45, size: 3, maxLife: 15 },
      { ox: 5, vx: 1.1 + pushBias, vy: -0.45, size: 3, maxLife: 15 },
      { ox: -2, vx: -0.5 + pushBias * 1.2, vy: -0.85, size: 4, maxLife: 18 },
      { ox: 2, vx: 0.5 + pushBias * 1.2, vy: -0.75, size: 2, maxLife: 14 },
    ];

    puffs.forEach((pf, idx) => {
      this.add({
        type: 'dust',
        x: centerX + pf.ox,
        y: footY - 2,
        vx: pf.vx,
        vy: pf.vy,
        life: 0,
        maxLife: pf.maxLife,
        size: pf.size,
        color: idx % 2 === 0 ? '#f4f4f4' : '#d8d0c8',
      });
    });
  }

  /** Landing dust cloud (subtle on normal hops, dramatic burst on high falls/statue slams) */
  public emitLandingDust(centerX: number, footY: number, heavy: boolean = false) {
    const count = heavy ? 6 : 3;
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const spread = heavy ? 1.0 + Math.floor(i / 2) * 0.55 : 0.8 + i * 0.25;
      this.add({
        type: 'dust',
        x: centerX + side * (heavy ? 6 : 4),
        y: footY - 3,
        vx: side * spread,
        vy: heavy ? -0.55 - (i % 2) * 0.35 : -0.35,
        life: 0,
        maxLife: heavy ? 18 : 13,
        size: heavy ? 4 : 3,
        color: i % 2 === 0 ? '#ffffff' : '#d8d0c8',
      });
    }
  }

  /** Skid braking dust puff kicked up while reversing direction at speed */
  public emitSkidDust(footX: number, footY: number, moveVx: number) {
    const dir = moveVx >= 0 ? 1 : -1;
    this.add({
      type: 'dust',
      x: footX,
      y: footY - 3,
      vx: dir * 0.65,
      vy: -0.45,
      life: 0,
      maxLife: 12,
      size: 3,
      color: '#e8e4dc',
    });
  }

  /** Colorful 8-way sparkles on collecting a power-up */
  public emitPowerUpSparkles(x: number, y: number) {
    const colors = ['#ffffff', '#fc5454', '#fce078', '#5c94fc'];
    this.add({
      type: 'impact_ring',
      x: x + 8,
      y: y + 12,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 12,
      size: 20,
      color: '#fce078',
    });
    for (let i = 0; i < 8; i++) {
      const angle = (Math.PI * 2 * i) / 8;
      this.add({
        type: 'sparkle',
        x: x + 8,
        y: y + 16,
        vx: Math.cos(angle) * 1.6,
        vy: Math.sin(angle) * 1.6 - 0.5,
        life: 0,
        maxLife: 26,
        color: colors[i % colors.length],
        size: 3,
      });
    }
  }

  /** Item-specific burst effects for collecting coins, W-coins, mushrooms, flowers, leaves, feathers, stars, bows, and 1-UPs */
  public emitItemCollect(x: number, y: number, itemType: Item['type']) {
    if (itemType === 'coin') {
      this.emitCoinSparkles(x, y);
      return;
    }

    const cx = x + 8;
    const cy = y + 8;

    const paletteByItem: Record<Exclude<Item['type'], 'coin'>, { ring: string; colors: string[]; bursts: number }> = {
      mushroom: { ring: '#fc5454', colors: ['#fc5454', '#fff0d0', '#ffffff'], bursts: 6 },
      fireflower: { ring: '#fc9838', colors: ['#fc5454', '#fc9838', '#fce078', '#ffffff'], bursts: 8 },
      leaf: { ring: '#f8b858', colors: ['#d87828', '#f8b858', '#fff4d0'], bursts: 7 },
      feather: { ring: '#fce078', colors: ['#fce078', '#58d8f8', '#ffffff'], bursts: 8 },
      femboy: { ring: '#ff70c8', colors: ['#ff70c8', '#ffd6eb', '#ffffff'], bursts: 6 },
      star: { ring: '#ffffff', colors: ['#fce078', '#58f8f8', '#78f858', '#ff70b8', '#ffffff'], bursts: 10 },
      '1up': { ring: '#78f858', colors: ['#00c838', '#78f858', '#ffffff'], bursts: 8 },
      w_coin: { ring: '#fce078', colors: ['#fce078', '#fc9838', '#ffffff'], bursts: 8 },
    };

    const cfg = paletteByItem[itemType];
    this.add({
      type: 'impact_ring',
      x: cx,
      y: cy,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: itemType === 'star' || itemType === 'w_coin' ? 15 : 12,
      size: itemType === 'star' || itemType === 'w_coin' ? 26 : 20,
      color: cfg.ring,
    });

    if (itemType === 'star' || itemType === 'w_coin') {
      this.add({
        type: 'impact_ring',
        x: cx,
        y: cy,
        vx: 0,
        vy: 0,
        life: 2,
        maxLife: 16,
        size: 16,
        color: '#ffffff',
      });
    }

    for (let i = 0; i < cfg.bursts; i++) {
      const angle = (Math.PI * 2 * i) / cfg.bursts + (Math.random() * 0.25 - 0.125);
      const speed = (itemType === 'star' ? 2.1 : 1.5) + Math.random() * 1.1;
      this.add({
        type: i % 2 === 0 ? 'star_burst' : 'coin_glint',
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.65,
        life: 0,
        maxLife: 22 + (i % 4) * 3,
        color: cfg.colors[i % cfg.colors.length],
        size: i % 2 === 0 ? 3 : 2,
        gravity: itemType === 'fireflower' ? -0.03 : 0.06,
        rotation: 0,
        rotSpeed: 0.18,
      });
    }

    if (itemType === 'femboy') {
      this.emitHeart(cx - 5, cy - 6);
      this.emitHeart(cx + 5, cy - 2);
    }
  }

  /** Flying enemy debris shards, impact shockwave, star bursts, and smoke poofs on defeating an enemy */
  public emitEnemyDefeat(
    x: number,
    y: number,
    enemyType?: EnemyType,
    defeatKind: EnemyDefeatKind = 'default'
  ) {
    const isBoss = enemyType === 'bowser' || defeatKind === 'boss';
    const isSquash = defeatKind === 'squash';
    const isFire = defeatKind === 'fire';
    const centerOffset = isBoss ? 14 : 8;
    const palette = isFire
      ? { primary: '#fc5454', secondary: '#fce078', accent: '#ffffff' }
      : this.getEnemyDebrisPalette(enemyType);
    const debrisColors = [palette.primary, palette.secondary, palette.accent];
    const debrisCount = isBoss ? 16 : isSquash ? 7 : isFire ? 8 : 10;

    // Expanding flying debris fragments that arc and scatter across the screen
    for (let i = 0; i < debrisCount; i++) {
      const dir = i % 2 === 0 ? -1 : 1;
      const speedX = (
        isBoss
          ? 1.6 + Math.random() * 3.2
          : isSquash
          ? 1.5 + Math.random() * 2.2
          : 1.1 + Math.random() * 2.5
      ) * dir;
      const speedY = isBoss
        ? -2.2 - Math.random() * 4.8
        : isSquash
        ? -0.8 - Math.random() * 2.4
        : -1.5 - Math.random() * 4.1;
      this.add({
        type: 'debris',
        x: x + centerOffset + (Math.random() * 8 - 4),
        y: y + centerOffset + (Math.random() * 6 - 3),
        vx: speedX,
        vy: speedY,
        life: 0,
        maxLife: (isBoss ? 52 : isSquash ? 30 : 40) + Math.floor(Math.random() * 16),
        size: isBoss ? 3 + (i % 3) : 2 + (i % 3),
        color: debrisColors[i % debrisColors.length],
        secondaryColor: '#ffffff',
        shape: i % 3 === 0 ? 'shell' : i % 2 === 0 ? 'splinter' : 'chunk',
        gravity: isFire ? 0.22 : 0.34,
        rotation: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.42,
      });
    }

    // Crisp impact shockwave ring
    this.add({
      type: 'impact_ring',
      x: x + centerOffset,
      y: y + centerOffset,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: isBoss ? 14 : 10,
      size: isBoss ? 28 : isSquash ? 18 : 16,
      color: palette.secondary,
    });

    if (isBoss) {
      this.add({
        type: 'impact_ring',
        x: x + centerOffset,
        y: y + centerOffset,
        vx: 0,
        vy: 0,
        life: 3,
        maxLife: 17,
        size: 36,
        color: '#fc9838',
      });
    }

    // Impact star bursts
    const starCount = isBoss ? 10 : isSquash ? 4 : 6;
    for (let i = 0; i < starCount; i++) {
      const angle = (Math.PI * 2 * i) / starCount;
      const speed = (isBoss ? 2.4 : isSquash ? 1.5 : 1.8) + Math.random() * 1.4;
      this.add({
        type: 'star_burst',
        x: x + centerOffset,
        y: y + centerOffset,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (isSquash ? 0.3 : 0.8),
        life: 0,
        maxLife: 18 + Math.floor(Math.random() * 8),
        color: isFire ? (i % 2 === 0 ? '#fc9838' : '#fce078') : i % 2 === 0 ? '#fffa50' : '#ffffff',
        size: isBoss ? 4 : 3,
        rotation: 0,
        rotSpeed: 0.2,
      });
    }

    // Smoke / enemy defeat poofs
    const poofCount = isBoss ? 6 : 4;
    for (let i = 0; i < poofCount; i++) {
      this.add({
        type: isFire || isSquash ? 'enemy_poof' : 'smoke',
        x: x + 4 + (i % 2) * 8,
        y: y + 4 + Math.floor(i / 2) * 6,
        vx: (Math.random() - 0.5) * (isSquash ? 2.0 : 1.5),
        vy: isSquash ? -0.35 - Math.random() * 0.5 : -0.6 - Math.random() * 0.8,
        life: 0,
        maxLife: isBoss ? 24 : 20,
        size: (isBoss ? 6 : 4) + Math.floor(Math.random() * 3),
        color: isFire ? '#fce078' : '#f8f8f8',
      });
    }
  }

  public emitHeart(x: number, y: number) {
    this.add({
      type: 'heart',
      x,
      y,
      vx: 0,
      vy: -0.95,
      life: 0,
      maxLife: 46,
      color: '#ff4d94',
    });
  }

  public emitBubble(x: number, y: number, size: number = 3, vy: number = -0.6) {
    this.add({
      type: 'bubble',
      x,
      y,
      vx: 0,
      vy,
      life: 0,
      maxLife: 85,
      size,
    });
  }

  public emitSmokePuff(x: number, y: number) {
    for (let i = 0; i < 4; i++) {
      const angle = (Math.PI * 2 * i) / 4 + Math.random() * 0.5;
      const speed = 0.7 + Math.random() * 0.9;
      this.add({
        type: 'smoke',
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.5,
        life: 0,
        maxLife: 22 + Math.floor(Math.random() * 6),
        size: 5 + (i % 3),
        color: i % 2 === 0 ? '#fcfcfc' : '#b8b8c8',
      });
    }
  }

  public emitScoreText(
    text: string,
    x: number,
    y: number,
    options?: { maxLife?: number; vy?: number; color?: string }
  ) {
    this.add({
      type: 'score_text',
      text,
      x,
      y,
      vx: 0,
      vy: options?.vy ?? -0.8,
      life: 0,
      maxLife: options?.maxLife ?? 30,
      color: options?.color,
    });
  }

  // --- RENDERING ---

  public render(
    ctx: CanvasRenderingContext2D,
    cameraX: number,
    nesWidth: number,
    atlas: SpriteAtlas,
    isHdMode: boolean = false
  ) {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const px = p.x - cameraX;
      if (px < -30 || px > nesWidth + 30) continue;

      if (p.type === 'brick_piece') {
        ctx.save();
        ctx.translate(px + 4, p.y + 4);
        if (p.rotation !== undefined) {
          ctx.rotate(p.rotation);
        }
        if (p.color) {
          // Theme-tinted pixel brick shard (underground / castle / underwater)
          ctx.fillStyle = p.color;
          ctx.fillRect(-4, -4, 8, 8);
          ctx.fillStyle = p.secondaryColor || '#ffffff';
          ctx.fillRect(-4, -4, 8, 2);
          ctx.fillRect(-4, -4, 2, 8);
          ctx.fillStyle = '#000000';
          ctx.fillRect(-4, 2, 8, 2);
        } else {
          ctx.drawImage(atlas.brickDebris, -4, -4);
        }
        ctx.restore();
      } else if (p.type === 'debris') {
        const progress = p.life / p.maxLife;
        const alpha = progress > 0.72 ? Math.max(0, 1 - (progress - 0.72) / 0.28) : 1;
        const sz = p.size || 3;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(Math.round(px), Math.round(p.y));
        if (p.rotation !== undefined) {
          ctx.rotate(p.rotation);
        }
        const w = p.shape === 'splinter' ? sz + 2 : sz;
        const h = p.shape === 'splinter' ? Math.max(2, sz - 1) : sz;
        ctx.fillStyle = '#000000';
        ctx.fillRect(-Math.floor(w / 2) - 1, -Math.floor(h / 2) - 1, w + 2, h + 2);
        ctx.fillStyle = p.color || '#c84c0c';
        ctx.fillRect(-Math.floor(w / 2), -Math.floor(h / 2), w, h);
        ctx.fillStyle = p.secondaryColor || '#ffffff';
        ctx.fillRect(-Math.floor(w / 2), -Math.floor(h / 2), Math.max(1, Math.floor(w / 2)), 1);
        ctx.restore();
      } else if (p.type === 'impact_ring') {
        const progress = p.life / p.maxLife;
        const alpha = Math.max(0, 1 - progress);
        const radius = 3 + progress * (p.size || 16);
        ctx.save();
        ctx.globalAlpha = alpha * 0.9;
        ctx.strokeStyle = p.color || '#ffffff';
        ctx.lineWidth = progress < 0.4 ? 2 : 1;
        if (isHdMode) {
          ctx.beginPath();
          ctx.arc(px, p.y, radius * 0.55, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.strokeRect(
            Math.round(px - radius / 2),
            Math.round(p.y - radius / 2),
            Math.round(radius),
            Math.round(radius)
          );
        }
        ctx.restore();
      } else if (p.type === 'coin_glint') {
        const alpha = Math.max(0, 1 - p.life / p.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color || '#fce078';
        const sz = p.size || 2;
        if (isHdMode) {
          // Razor-sharp 4-point twinkle star
          ctx.beginPath();
          ctx.moveTo(px, p.y - sz * 1.45);
          ctx.quadraticCurveTo(px + sz * 0.25, p.y - sz * 0.25, px + sz * 1.45, p.y);
          ctx.quadraticCurveTo(px + sz * 0.25, p.y + sz * 0.25, px, p.y + sz * 1.45);
          ctx.quadraticCurveTo(px - sz * 0.25, p.y + sz * 0.25, px - sz * 1.45, p.y);
          ctx.quadraticCurveTo(px - sz * 0.25, p.y - sz * 0.25, px, p.y - sz * 1.45);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(px, p.y, Math.max(0.8, sz * 0.35), 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(px - sz, p.y, sz * 2 + 1, 1);
          ctx.fillRect(px, p.y - sz, 1, sz * 2 + 1);
          ctx.fillRect(px - 1, p.y - 1, 3, 3);
        }
        ctx.restore();
      } else if (p.type === 'star_burst') {
        const alpha = Math.max(0, 1 - p.life / p.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(px, p.y);
        if (p.rotation !== undefined) {
          ctx.rotate(p.rotation);
        }
        ctx.fillStyle = p.color || '#fffa50';
        const sz = p.size || 3;
        if (isHdMode) {
          ctx.beginPath();
          ctx.moveTo(0, -sz * 2.1);
          ctx.quadraticCurveTo(sz * 0.35, -sz * 0.35, sz * 2.1, 0);
          ctx.quadraticCurveTo(sz * 0.35, sz * 0.35, 0, sz * 2.1);
          ctx.quadraticCurveTo(-sz * 0.35, sz * 0.35, -sz * 2.1, 0);
          ctx.quadraticCurveTo(-sz * 0.35, -sz * 0.35, 0, -sz * 2.1);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(0, 0, Math.max(1.0, sz * 0.45), 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-sz * 1.8, -1, sz * 3.6, 2);
          ctx.fillRect(-1, -sz * 1.8, 2, sz * 3.6);
          ctx.fillRect(-sz, -sz, sz * 2, sz * 2);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(-1, -1, 2, 2);
        }
        ctx.restore();
      } else if (p.type === 'dust') {
        const progress = p.life / p.maxLife;
        const alpha = Math.max(0, 1 - progress);
        const sz = Math.max(2, (p.size || 3) + progress * 2.5);
        ctx.save();
        ctx.globalAlpha = alpha * 0.85;
        ctx.fillStyle = p.color || '#e8e4dc';
        if (isHdMode) {
          ctx.beginPath();
          ctx.arc(px, p.y, sz * 0.52, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
          ctx.beginPath();
          ctx.arc(px - sz * 0.12, p.y - sz * 0.12, sz * 0.25, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(Math.round(px - sz / 2), Math.round(p.y - sz / 2), Math.round(sz), Math.round(sz));
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(Math.round(px - sz / 4), Math.round(p.y - sz / 4), Math.max(1, Math.round(sz / 2)), Math.max(1, Math.round(sz / 2)));
        }
        ctx.restore();
      } else if (p.type === 'smoke' || p.type === 'enemy_poof') {
        const alpha = Math.max(0, 1 - p.life / p.maxLife);
        const sz = (p.size || 4) + (p.life / p.maxLife) * 3;
        ctx.save();
        ctx.globalAlpha = alpha * 0.9;
        ctx.fillStyle = p.color || '#f8f8f8';
        if (isHdMode) {
          ctx.beginPath();
          ctx.arc(px, p.y, sz * 0.55, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
          ctx.beginPath();
          ctx.arc(px - sz * 0.14, p.y - sz * 0.14, sz * 0.28, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(px - sz / 2, p.y - sz / 2, sz, sz);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(px - sz / 4, p.y - sz / 4, sz / 2, sz / 2);
        }
        ctx.restore();
      } else if (p.type === 'sparkle') {
        const alpha = Math.max(0, 1 - (p.life / p.maxLife) * 0.6);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color || '#fce078';
        const sz = p.size || 4;
        if (isHdMode) {
          ctx.beginPath();
          ctx.arc(px + sz * 0.5, p.y + sz * 0.5, sz * 0.45, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(px + sz * 0.5, p.y + sz * 0.5, sz * 0.2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(px, p.y, sz, sz);
        }
        ctx.restore();
      } else if (p.type === 'bubble') {
        const sz = p.size || 3;
        if (isHdMode) {
          ctx.save();
          ctx.strokeStyle = 'rgba(205, 248, 255, 0.9)';
          ctx.lineWidth = 0.75;
          ctx.fillStyle = 'rgba(136, 232, 255, 0.28)';
          ctx.beginPath();
          ctx.arc(px + sz * 0.5, p.y + sz * 0.5, sz * 0.55, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
          ctx.beginPath();
          ctx.arc(px + sz * 0.3, p.y + sz * 0.3, Math.max(0.5, sz * 0.18), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else {
          ctx.fillStyle = '#88e8ff';
          ctx.fillRect(px, p.y, sz, sz);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(px, p.y, 1, 1);
        }
      } else if (p.type === 'heart') {
        const alpha = p.life > p.maxLife * 0.65
          ? Math.max(0, 1 - (p.life - p.maxLife * 0.65) / (p.maxLife * 0.35))
          : 1;
        const hx = Math.round(px) - 4;
        const hy = Math.round(p.y) - 4;
        ctx.save();
        ctx.globalAlpha = alpha;
        if (isHdMode) {
          const cx = px;
          const cy = p.y;
          ctx.beginPath();
          ctx.moveTo(cx, cy + 4.4);
          ctx.bezierCurveTo(cx - 6.2, cy + 0.6, cx - 5.2, cy - 4.8, cx, cy - 1.6);
          ctx.bezierCurveTo(cx + 5.2, cy - 4.8, cx + 6.2, cy + 0.6, cx, cy + 4.4);
          ctx.closePath();
          ctx.fillStyle = p.color || '#ff4d94';
          ctx.fill();
          ctx.lineWidth = 0.9;
          ctx.strokeStyle = '#5c0026';
          ctx.stroke();
          ctx.fillStyle = '#ffd6eb';
          ctx.beginPath();
          ctx.ellipse(cx - 1.9, cy - 1.4, 1.1, 0.7, -0.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = '#4a0020';
          ctx.fillRect(hx + 1, hy - 1, 2, 1);
          ctx.fillRect(hx + 6, hy - 1, 2, 1);
          ctx.fillRect(hx, hy, 4, 1);
          ctx.fillRect(hx + 5, hy, 4, 1);
          ctx.fillRect(hx - 1, hy + 1, 11, 3);
          ctx.fillRect(hx, hy + 4, 9, 1);
          ctx.fillRect(hx + 1, hy + 5, 7, 1);
          ctx.fillRect(hx + 2, hy + 6, 5, 1);
          ctx.fillRect(hx + 3, hy + 7, 3, 1);
          ctx.fillRect(hx + 4, hy + 8, 1, 1);

          ctx.fillStyle = p.color || '#ff4d94';
          ctx.fillRect(hx + 1, hy, 2, 1);
          ctx.fillRect(hx + 6, hy, 2, 1);
          ctx.fillRect(hx, hy + 1, 4, 1);
          ctx.fillRect(hx + 5, hy + 1, 4, 1);
          ctx.fillRect(hx, hy + 2, 9, 2);
          ctx.fillRect(hx + 1, hy + 4, 7, 1);
          ctx.fillRect(hx + 2, hy + 5, 5, 1);
          ctx.fillRect(hx + 3, hy + 6, 3, 1);
          ctx.fillRect(hx + 4, hy + 7, 1, 1);

          ctx.fillStyle = '#ffd6eb';
          ctx.fillRect(hx + 1, hy + 1, 1, 2);
        }
        ctx.restore();
      } else if (p.type === 'score_text' && p.text) {
        const alpha = Math.max(0, 1 - (p.life / p.maxLife) * 0.5);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = '8px "Press Start 2P", monospace';
        ctx.fillStyle = '#000000';
        ctx.fillText(p.text, px + 1, p.y + 1);
        ctx.fillStyle = p.color || '#ffffff';
        ctx.fillText(p.text, px, p.y);
        ctx.restore();
      }
    }
  }
}
