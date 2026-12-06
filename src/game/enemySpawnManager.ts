/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Enemy, EnemyType, LevelData, TileType } from './types.ts';

export interface SpawnDifficultyProfile {
  stage: number;
  cycleNumber: number;
  theme: LevelData['theme'];
  speedMultiplier: number;
  baseSpawnChance: number;
  clusterChance: number;
  piranhaChance: number;
  dynamicIntervalFrames: number;
  maxDynamicActive: number;
  unlockedTypes: EnemyType[];
}

export interface DynamicSpawnContext {
  level: LevelData;
  cameraX: number;
  nesWidth: number;
  tileSize: number;
  marioX: number;
  marioY: number;
  enemies: Enemy[];
  isSolidTile: (type: TileType) => boolean;
  nextId: () => number;
}

export class EnemySpawnManager {
  private spawnTimer: number = 0;
  private waveCount: number = 0;
  private stage: number = 0;
  private theme: LevelData['theme'] = 'overworld';

  public reset(stage: number = 0, theme: LevelData['theme'] = 'overworld') {
    this.stage = Math.max(0, Math.floor(stage));
    this.theme = theme;
    this.spawnTimer = 0;
    this.waveCount = 0;
  }

  public getProfile(): SpawnDifficultyProfile {
    return EnemySpawnManager.getProfile(Math.max(1, this.stage || 1), this.theme);
  }

  public static getCycleNumber(stage: number): number {
    const safeStage = Math.max(1, Math.floor(stage));
    return Math.floor((safeStage - 1) / 5) + 1;
  }

  public static getProfile(stage: number, theme: LevelData['theme']): SpawnDifficultyProfile {
    const safeStage = Math.max(1, Math.floor(stage));
    const cycleNumber = EnemySpawnManager.getCycleNumber(safeStage);
    const diffRatio = Math.min(1, (safeStage - 1) / 14);

    // Speed ramps up steadily with both stage and cycle
    const speedMultiplier = Number((1 + Math.min(1.25, (safeStage - 1) * 0.08 + (cycleNumber - 1) * 0.05)).toFixed(2));

    // Spawn density & pack frequency grow each cycle
    const baseSpawnChance = Math.min(0.97, 0.58 + (cycleNumber - 1) * 0.11 + diffRatio * 0.12);
    const clusterChance = Math.min(0.82, 0.22 + (cycleNumber - 1) * 0.16 + diffRatio * 0.18);
    const piranhaChance = Math.min(0.95, 0.35 + (cycleNumber - 1) * 0.16 + diffRatio * 0.25);

    // Runtime dynamic spawn frequency increases (shorter cooldown frames as cycle increases)
    // Cycle 1: ~375-315 frames, Cycle 2: ~297-240 frames, Cycle 3: ~219-165 frames, Cycle 4+: ~105 frames
    const dynamicIntervalFrames = Math.max(
      105,
      Math.round(375 - (cycleNumber - 1) * 78 - ((safeStage - 1) % 5) * 12)
    );

    const maxDynamicActive = Math.min(12, 4 + cycleNumber * 2);

    // Progressive enemy roster: faster & tactical types unlock as stage/cycle advances
    const unlockedTypes: EnemyType[] = [];
    if (theme === 'underwater') {
      unlockedTypes.push('cheep_cheep', 'blooper', 'urchin');
      if (cycleNumber >= 2 || safeStage >= 3) {
        unlockedTypes.push('fast_cheep', 'torpedo_ted');
      }
    } else if (theme === 'ghost_house') {
      unlockedTypes.push('boo', 'dry_bones', 'swoop', 'shy_guy');
      if (cycleNumber >= 2 || safeStage >= 3) {
        unlockedTypes.push('magikoopa', 'fuzzy');
      }
    } else {
      unlockedTypes.push('goomba', 'galoomba', 'koopa', 'paratroopa', 'para_goomba', 'shy_guy');
      if (theme === 'desert') {
        unlockedTypes.push('pokey', 'boomerang_bro');
      }
      if (theme === 'underground' || theme === 'volcano') {
        unlockedTypes.push('swoop', 'spike_top', 'fire_bro');
      }
      if (theme === 'forest') {
        unlockedTypes.push('wiggler', 'fuzzy');
      }
      if (theme === 'sky' || theme === 'star_world') {
        unlockedTypes.push('fuzzy', 'sumo_bro');
      }
      if (cycleNumber >= 2 || safeStage >= 3) {
        unlockedTypes.push('red_koopa', 'bob_omb', 'chain_chomp');
      }
      if (cycleNumber >= 2 || safeStage >= 2 || theme === 'castle') {
        unlockedTypes.push('hammer_bro', 'spike_top', 'fire_bro', 'boomerang_bro');
      }
      if (theme === 'castle' || cycleNumber >= 3) {
        unlockedTypes.push('magikoopa', 'koopatrol', 'sumo_bro');
      }
      if (cycleNumber >= 3 || (cycleNumber >= 2 && theme === 'castle')) {
        unlockedTypes.push('bullet_bill', 'lakitu');
      }
    }

    return {
      stage: safeStage,
      cycleNumber,
      theme,
      speedMultiplier,
      baseSpawnChance,
      clusterChance,
      piranhaChance,
      dynamicIntervalFrames,
      maxDynamicActive,
      unlockedTypes,
    };
  }

  public static getEnemyDimensions(type: EnemyType): { width: number; height: number } {
    switch (type) {
      case 'bowser':
      case 'thwomp':
      case 'boom_boom':
        return { width: 24, height: 24 };
      case 'bowser_jr':
        return { width: 20, height: 24 };
      case 'chain_chomp':
        return { width: 20, height: 20 };
      case 'chargin_chuck':
      case 'sumo_bro':
        return { width: 18, height: 24 };
      case 'pokey':
        return { width: 16, height: 32 };
      case 'wiggler':
        return { width: 24, height: 16 };
      case 'koopa':
      case 'red_koopa':
      case 'paratroopa':
      case 'hammer_bro':
      case 'dry_bones':
      case 'rex':
      case 'lakitu':
      case 'magikoopa':
      case 'koopatrol':
      case 'fire_bro':
      case 'boomerang_bro':
        return { width: 16, height: 24 };
      default:
        return { width: 16, height: 16 };
    }
  }

  public static getInitialVelocity(type: EnemyType, speedMult: number, direction: -1 | 1 = -1): number {
    let baseSpeed = 0.7;
    switch (type) {
      case 'goomba':
        baseSpeed = 0.72;
        break;
      case 'koopa':
        baseSpeed = 0.78;
        break;
      case 'red_koopa':
        baseSpeed = 1.28;
        break;
      case 'paratroopa':
        baseSpeed = 1.18;
        break;
      case 'hammer_bro':
        baseSpeed = 0.52;
        break;
      case 'cheep_cheep':
        baseSpeed = 0.82;
        break;
      case 'fast_cheep':
        baseSpeed = 1.52;
        break;
      case 'blooper':
        baseSpeed = 0.85;
        break;
      case 'bullet_bill':
        baseSpeed = 2.2;
        break;
      case 'bowser':
        baseSpeed = 0.45;
        break;
      case 'boo':
        baseSpeed = 0.78;
        break;
      case 'dry_bones':
        baseSpeed = 0.75;
        break;
      case 'spiny':
        baseSpeed = 0.85;
        break;
      case 'buzzy_beetle':
        baseSpeed = 0.78;
        break;
      case 'monty_mole':
        baseSpeed = 1.25;
        break;
      case 'chargin_chuck':
        baseSpeed = 1.35;
        break;
      case 'rex':
        baseSpeed = 0.85;
        break;
      case 'thwomp':
        baseSpeed = 0;
        break;
      case 'spike_top':
        baseSpeed = 0.80;
        break;
      case 'bob_omb':
        baseSpeed = 0.78;
        break;
      case 'para_goomba':
        baseSpeed = 0.88;
        break;
      case 'swoop':
        baseSpeed = 0;
        break;
      case 'pokey':
        baseSpeed = 0.44;
        break;
      case 'lakitu':
        baseSpeed = 0.95;
        break;
      case 'magikoopa':
        baseSpeed = 0.55;
        break;
      case 'wiggler':
        baseSpeed = 0.68;
        break;
      case 'torpedo_ted':
        baseSpeed = 2.05;
        break;
      case 'boom_boom':
        baseSpeed = 1.18;
        break;
      case 'galoomba':
        baseSpeed = 0.74;
        break;
      case 'chain_chomp':
        baseSpeed = 0;
        break;
      case 'shy_guy':
        baseSpeed = 0.88;
        break;
      case 'koopatrol':
        baseSpeed = 0.92;
        break;
      case 'fire_bro':
        baseSpeed = 0.54;
        break;
      case 'boomerang_bro':
        baseSpeed = 0.56;
        break;
      case 'fuzzy':
        baseSpeed = 0;
        break;
      case 'sumo_bro':
        baseSpeed = 0.42;
        break;
      case 'urchin':
        baseSpeed = 0;
        break;
      case 'bowser_jr':
        baseSpeed = 1.24;
        break;
      default:
        baseSpeed = 0.7;
        break;
    }
    return Number((direction * baseSpeed * speedMult).toFixed(3));
  }

  public static pickEnemyType(
    stage: number,
    theme: LevelData['theme'],
    rand: () => number,
    options: { allowAerial?: boolean; forDynamicWave?: boolean } = {}
  ): EnemyType {
    const profile = EnemySpawnManager.getProfile(stage, theme);
    const { cycleNumber } = profile;
    const allowAerial = options.allowAerial ?? true;
    const forDynamic = options.forDynamicWave ?? false;

    if (theme === 'underwater') {
      const r = rand();
      const torpedoWeight = profile.unlockedTypes.includes('torpedo_ted') ? 0.14 : 0;
      const urchinWeight = !forDynamic && profile.unlockedTypes.includes('urchin') ? 0.14 : 0;
      const fastCheepWeight = cycleNumber >= 2 ? Math.min(0.38, 0.15 + (cycleNumber - 2) * 0.10) : stage >= 3 ? 0.12 : 0;
      const blooperWeight = Math.min(0.32, 0.22 + (cycleNumber - 1) * 0.04);
      if (r < torpedoWeight) return 'torpedo_ted';
      if (r < torpedoWeight + urchinWeight) return 'urchin';
      if (r < torpedoWeight + urchinWeight + fastCheepWeight) return 'fast_cheep';
      if (r < torpedoWeight + urchinWeight + fastCheepWeight + blooperWeight) return 'blooper';
      return 'cheep_cheep';
    }

    if (theme === 'ghost_house') {
      const r = rand();
      if (profile.unlockedTypes.includes('magikoopa') && r < 0.14) return 'magikoopa';
      if (profile.unlockedTypes.includes('fuzzy') && r < 0.28) return 'fuzzy';
      if (allowAerial && r < 0.44) return 'swoop';
      if (r < 0.56) return 'shy_guy';
      return allowAerial && r < 0.78 ? 'boo' : 'dry_bones';
    }

    const r = rand();
    // Bullet Bill: fast horizontal threat unlocked in Cycle 3+ (and Cycle 2 Castle)
    const bulletChance =
      allowAerial && profile.unlockedTypes.includes('bullet_bill')
        ? (forDynamic ? Math.min(0.28, 0.14 + (cycleNumber - 2) * 0.05) : Math.min(0.18, 0.08 + (cycleNumber - 2) * 0.04))
        : 0;

    // Lakitu: cloud rider throwing Spinys
    const lakituChance =
      allowAerial && !forDynamic && profile.unlockedTypes.includes('lakitu')
        ? 0.08
        : 0;

    // Magikoopa: wizard in castles/late cycles
    const magikoopaChance = profile.unlockedTypes.includes('magikoopa') ? 0.09 : 0;

    // Paratroopa / Para-Goomba: winged bouncers
    const paratroopaChance =
      allowAerial && profile.unlockedTypes.includes('paratroopa')
        ? Math.min(0.22, 0.11 + (cycleNumber - 1) * 0.04)
        : 0;
    const paraGoombaChance =
      allowAerial && profile.unlockedTypes.includes('para_goomba')
        ? 0.10
        : 0;

    // Bob-omb / Spike Top / Theme specials
    const bobOmbChance = profile.unlockedTypes.includes('bob_omb') ? 0.10 : 0;
    const spikeTopChance = profile.unlockedTypes.includes('spike_top') ? 0.09 : 0;
    const biomeSpecialChance =
      profile.unlockedTypes.includes('pokey') ||
      profile.unlockedTypes.includes('wiggler') ||
      (allowAerial && profile.unlockedTypes.includes('swoop'))
        ? 0.12
        : 0;

    // Hammer Brother / Fire Bro / Boomerang Bro / Sumo Bro / Koopatrol
    const hammerBroChance = profile.unlockedTypes.includes('hammer_bro')
      ? Math.min(0.14, 0.08 + (cycleNumber - 1) * 0.025)
      : 0;
    const eliteBroChance =
      profile.unlockedTypes.includes('fire_bro') ||
      profile.unlockedTypes.includes('boomerang_bro') ||
      profile.unlockedTypes.includes('koopatrol') ||
      profile.unlockedTypes.includes('sumo_bro')
        ? 0.11
        : 0;

    // Red Koopa: fast ground runner unlocked from Stage 3+ / Cycle 2+
    const redKoopaChance = profile.unlockedTypes.includes('red_koopa')
      ? Math.min(0.18, 0.10 + (cycleNumber - 1) * 0.03)
      : 0;

    // Classic Green Koopa + Shy Guy + Galoomba
    const koopaChance = Math.max(0.10, 0.18 - (cycleNumber - 1) * 0.025);
    const galoombaChance = profile.unlockedTypes.includes('galoomba') ? 0.09 : 0;
    const shyGuyChance = profile.unlockedTypes.includes('shy_guy') ? 0.08 : 0;

    let acc = bulletChance;
    if (r < acc) return 'bullet_bill';
    acc += lakituChance;
    if (r < acc) return 'lakitu';
    acc += magikoopaChance;
    if (r < acc) return 'magikoopa';
    acc += paratroopaChance;
    if (r < acc) return 'paratroopa';
    acc += paraGoombaChance;
    if (r < acc) return 'para_goomba';
    acc += bobOmbChance;
    if (r < acc) return 'bob_omb';
    acc += spikeTopChance;
    if (r < acc) return 'spike_top';
    acc += biomeSpecialChance;
    if (r < acc) {
      if (profile.unlockedTypes.includes('pokey')) return 'pokey';
      if (profile.unlockedTypes.includes('wiggler')) return 'wiggler';
      if (allowAerial && profile.unlockedTypes.includes('swoop')) return 'swoop';
    }
    acc += hammerBroChance;
    if (r < acc) return 'hammer_bro';
    acc += eliteBroChance;
    if (r < acc) {
      if (profile.unlockedTypes.includes('koopatrol') && rand() < 0.35) return 'koopatrol';
      if (profile.unlockedTypes.includes('sumo_bro') && rand() < 0.35) return 'sumo_bro';
      if (profile.unlockedTypes.includes('boomerang_bro') && rand() < 0.5) return 'boomerang_bro';
      if (profile.unlockedTypes.includes('fire_bro')) return 'fire_bro';
    }
    acc += redKoopaChance;
    if (r < acc) return 'red_koopa';
    acc += koopaChance;
    if (r < acc) return 'koopa';
    acc += galoombaChance;
    if (r < acc) return 'galoomba';
    acc += shyGuyChance;
    if (r < acc) return 'shy_guy';
    return 'goomba';
  }

  public static createSpawnSpec(
    type: EnemyType,
    tx: number,
    tyTile: number,
    rand: () => number = Math.random
  ): { type: EnemyType; x: number; y: number } {
    if (type === 'cheep_cheep' || type === 'fast_cheep' || type === 'blooper' || type === 'torpedo_ted' || type === 'urchin') {
      const swimY = (4 + Math.floor(rand() * 7)) * 16;
      return {
        type,
        x: tx * 16,
        y: Math.min(swimY, (tyTile - 1) * 16),
      };
    }

    if (type === 'bullet_bill') {
      const flightRow = Math.max(4, Math.min(11, tyTile - 2 - Math.floor(rand() * 3)));
      return {
        type,
        x: tx * 16,
        y: flightRow * 16,
      };
    }

    if (type === 'lakitu') {
      return {
        type,
        x: tx * 16,
        y: 36,
      };
    }

    if (type === 'swoop') {
      return {
        type,
        x: tx * 16,
        y: Math.max(32, (tyTile - 5) * 16),
      };
    }

    if (type === 'fuzzy') {
      return {
        type,
        x: tx * 16,
        y: Math.max(48, (tyTile - 3) * 16),
      };
    }

    if (type === 'boo') {
      const floatRow = Math.max(3, Math.min(9, tyTile - 3 - Math.floor(rand() * 4)));
      return {
        type,
        x: tx * 16,
        y: floatRow * 16,
      };
    }

    if (type === 'thwomp') {
      return {
        type,
        x: tx * 16,
        y: Math.max(48, (tyTile - 4) * 16),
      };
    }

    const { height } = EnemySpawnManager.getEnemyDimensions(type);
    if (height > 16) {
      return {
        type,
        x: tx * 16,
        y: type === 'paratroopa' ? (tyTile - 2) * 16 : (tyTile + 1) * 16 - height,
      };
    }

    return {
      type,
      x: tx * 16,
      y: tyTile * 16,
    };
  }

  /**
   * Generates static enemy placements for a procedural endless chunk based on the current level cycle.
   */
  public static generateChunkSpawns(
    stage: number,
    theme: LevelData['theme'],
    rand: () => number,
    txOptions: number[],
    tyTile: number,
    chunkDifficultyBoost: number = 0
  ): { type: EnemyType; x: number; y: number }[] {
    const profile = EnemySpawnManager.getProfile(stage, theme);
    const boostedBase = Math.min(0.98, profile.baseSpawnChance + chunkDifficultyBoost * 0.14);
    const boostedCluster = Math.min(0.88, profile.clusterChance + chunkDifficultyBoost * 0.16);
    if (rand() >= boostedBase || txOptions.length === 0) {
      return [];
    }

    const spawned: { type: EnemyType; x: number; y: number }[] = [];
    const primaryType = EnemySpawnManager.pickEnemyType(stage, theme, rand, { allowAerial: true });
    spawned.push(EnemySpawnManager.createSpawnSpec(primaryType, txOptions[0], tyTile, rand));

    // Additional cluster enemies as cycles and chunk progress advance
    if (txOptions.length >= 2 && rand() < boostedCluster) {
      const secondType = EnemySpawnManager.pickEnemyType(stage, theme, rand, { allowAerial: true });
      spawned.push(EnemySpawnManager.createSpawnSpec(secondType, txOptions[1], tyTile, rand));
    }

    if (
      txOptions.length >= 3 &&
      (profile.cycleNumber >= 2 || chunkDifficultyBoost >= 0.45) &&
      rand() < boostedCluster * 0.65
    ) {
      const thirdType = EnemySpawnManager.pickEnemyType(stage, theme, rand, { allowAerial: true });
      spawned.push(EnemySpawnManager.createSpawnSpec(thirdType, txOptions[2], tyTile, rand));
    }

    return spawned;
  }

  /**
   * Runtime dynamic wave spawner: feeds faster enemy waves from just beyond the right edge
   * of the camera as the endless cycle advances.
   */
  public update(ctx: DynamicSpawnContext): Enemy[] {
    const { level, cameraX, nesWidth, tileSize, marioX, marioY, enemies, isSolidTile, nextId } = ctx;

    // Only run dynamic reinforcement waves in endless stages and outside boss/finish zones
    if (!level.endlessStage || level.endlessStage < 1 || level.id === 'secret-vault') {
      return [];
    }

    this.stage = level.endlessStage;
    this.theme = level.theme;
    const profile = this.getProfile();

    const spawnX = cameraX + nesWidth + 12;
    const finishCutoffX =
      level.theme === 'castle'
        ? (level.width - 34) * tileSize
        : (level.dryFinishStartX ?? level.flagX) - 96;

    if (spawnX >= finishCutoffX) {
      return [];
    }

    this.spawnTimer++;
    if (this.spawnTimer < profile.dynamicIntervalFrames) {
      return [];
    }
    this.spawnTimer = 0;

    // Cap nearby active enemies so the screen stays challenging but fair
    const activeNearScreen = enemies.filter(
      e => e.alive && e.x >= cameraX - 32 && e.x <= cameraX + nesWidth + 48
    ).length;
    if (activeNearScreen >= profile.maxDynamicActive) {
      return [];
    }

    this.waveCount++;
    const rand = Math.random;
    const spawned: Enemy[] = [];
    const waveSize =
      profile.cycleNumber >= 3 && rand() < profile.clusterChance * 0.65
        ? 2
        : 1;

    for (let i = 0; i < waveSize; i++) {
      if (activeNearScreen + spawned.length >= profile.maxDynamicActive) break;

      const candidateX = spawnX + i * 24;
      if (candidateX >= finishCutoffX) break;

      const type = EnemySpawnManager.pickEnemyType(this.stage, this.theme, rand, {
        allowAerial: true,
        forDynamicWave: true,
      });

      const enemy = this.tryBuildDynamicEnemy(type, candidateX, level, tileSize, marioY, profile.speedMultiplier, isSolidTile, nextId);
      if (enemy && Math.abs(enemy.x - marioX) > 72) {
        spawned.push(enemy);
      }
    }

    return spawned;
  }

  private tryBuildDynamicEnemy(
    type: EnemyType,
    spawnX: number,
    level: LevelData,
    tileSize: number,
    marioY: number,
    speedMult: number,
    isSolidTile: DynamicSpawnContext['isSolidTile'],
    nextId: () => number
  ): Enemy | null {
    const tx = Math.floor(spawnX / tileSize);
    if (tx < 2 || tx >= level.width - 4) return null;

    const { width, height } = EnemySpawnManager.getEnemyDimensions(type);
    const vx = EnemySpawnManager.getInitialVelocity(type, speedMult, -1);

    if (type === 'cheep_cheep' || type === 'fast_cheep' || type === 'blooper' || type === 'torpedo_ted' || type === 'urchin') {
      const minY = 48;
      const maxY = 10 * tileSize;
      const clampedMarioY = Math.max(minY, Math.min(maxY, marioY));
      const offsetY = (Math.random() - 0.5) * 48;
      const y = Math.max(minY, Math.min(maxY, Math.round(clampedMarioY + offsetY)));
      return {
        id: nextId(),
        type,
        x: spawnX,
        y,
        vx,
        vy: 0,
        width,
        height,
        alive: true,
        state: 'walk',
        stateTimer: Math.floor(Math.random() * 40),
        facing: 'left',
        animFrame: 0,
        animTimer: 0,
        homeY: type === 'urchin' ? y : undefined,
      };
    }

    if (type === 'bullet_bill' || type === 'boo' || type === 'lakitu' || type === 'swoop' || type === 'fuzzy') {
      const targetY =
        type === 'lakitu'
          ? 36
          : type === 'swoop'
          ? 44
          : Math.max(56, Math.min(11 * tileSize, Math.round(marioY - 4 + (Math.random() - 0.5) * 28)));
      return {
        id: nextId(),
        type,
        x: spawnX,
        y: targetY,
        vx,
        vy: 0,
        width,
        height,
        alive: true,
        state: 'walk',
        stateTimer: 0,
        facing: 'left',
        animFrame: 0,
        animTimer: 0,
        homeY: type === 'swoop' || type === 'lakitu' || type === 'fuzzy' ? targetY : undefined,
        swoopPhase: type === 'swoop' ? 'hanging' : undefined,
        originX: spawnX,
        fireTimer: type === 'lakitu' ? 95 : undefined,
      };
    }

    // Ground & hopping enemies must find a solid surface without spawning inside solid blocks
    let surfaceRow = -1;
    for (let ty = 3; ty < level.height; ty++) {
      const tile = level.tiles[ty]?.[tx];
      const above1 = level.tiles[ty - 1]?.[tx];
      const above2 = level.tiles[ty - 2]?.[tx];
      if (
        tile &&
        isSolidTile(tile.type) &&
        (!above1 || !isSolidTile(above1.type)) &&
        (!above2 || !isSolidTile(above2.type))
      ) {
        surfaceRow = ty;
        break;
      }
    }

    if (surfaceRow === -1) {
      return null;
    }

    const spawnY =
      type === 'paratroopa'
        ? Math.max(48, surfaceRow * tileSize - height - 18)
        : type === 'thwomp'
        ? Math.max(40, surfaceRow * tileSize - height - 64)
        : surfaceRow * tileSize - height;

    return {
      id: nextId(),
      type,
      x: spawnX,
      y: spawnY,
      vx,
      vy: type === 'paratroopa' ? -2.8 : 0,
      width,
      height,
      alive: true,
      state: 'walk',
      stateTimer: 0,
      facing: 'left',
      animFrame: 0,
      animTimer: 0,
      hp:
        type === 'bowser_jr'
          ? 4
          : type === 'chargin_chuck' || type === 'boom_boom'
          ? 3
          : type === 'rex' || type === 'wiggler' || type === 'sumo_bro'
          ? 2
          : undefined,
      homeY: type === 'thwomp' || type === 'chain_chomp' ? spawnY : undefined,
      thwompPhase: type === 'thwomp' ? 'idle' : undefined,
      originX: spawnX,
      fireTimer:
        type === 'hammer_bro' || type === 'fire_bro' || type === 'boomerang_bro'
          ? 42
          : type === 'magikoopa' || type === 'sumo_bro' || type === 'bowser_jr'
          ? 68
          : undefined,
    };
  }
}
