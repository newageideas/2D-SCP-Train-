import type { LoadedAssets } from './assets';
import { soundEngine } from './audio';
import { CANVAS_WIDTH, LEVELS } from './levels';
import { renderGameScene } from './sprites';
import { triggerHaptic } from '../lib/progress';
import type {
  Enemy,
  FloatingCallout,
  HudSnapshot,
  InputSnapshot,
  Interactable,
  LevelBlueprint,
  Particle,
  Player,
  RunStats,
  Shockwave,
  StoryTrigger,
} from './types';

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onLevelComplete: (completedLevelIndex: number, stats: RunStats) => void;
}

const GRAVITY = 1780;
const MOVE_SPEED = 315;
const JUMP_VELOCITY = -675;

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

export class NightlineEngine {
  private levelIndex = 0;
  private level: LevelBlueprint = LEVELS[0];
  private assets: LoadedAssets;
  private callbacks: EngineCallbacks;

  private player!: Player;
  private enemies: Enemy[] = [];
  private interactables: Interactable[] = [];
  private storyTriggers: StoryTrigger[] = [];
  private particles: Particle[] = [];
  private shockwaves: Shockwave[] = [];
  private callouts: FloatingCallout[] = [];

  private cameraX = 0;
  private time = 0;
  private hitstopTimer = 0;
  private shakeTimer = 0;
  private shakeIntensity = 0;
  private flickerValue = 1;
  private flickerTimer = 0;

  private objective = '';
  private whisperText = '';
  private whisperTimer = 0;
  private interactPrompt: string | null = null;
  private flags = new Set<string>();

  private playerDead = false;
  private deathTimer = 0;
  private paused = false;
  private transitioning = false;
  private transitionTimer = 0;
  private transitionTitle = '';
  private transitionSubtitle = '';

  private activeDoorId: string | null = null;
  private doorOpenTimer = 0;
  private doorOpenDuration = 0.72;
  private railBumpTimer = 2.1;

  private elapsedSeconds = 0;
  private braveHits = 0;
  private restarts = 0;
  private hudThrottle = 0;

  constructor(assets: LoadedAssets, callbacks: EngineCallbacks, startLevelIndex = 0) {
    this.assets = assets;
    this.callbacks = callbacks;
    this.loadLevel(startLevelIndex, false);
  }

  public setAssets(assets: LoadedAssets) {
    this.assets = assets;
  }

  public getLevelIndex(): number {
    return this.levelIndex;
  }

  public setPaused(p: boolean) {
    this.paused = p;
    this.emitHud(true);
  }

  public togglePause() {
    if (this.playerDead) return;
    this.paused = !this.paused;
    this.emitHud(true);
  }

  public restartCurrentCar() {
    this.restarts += 1;
    this.loadLevel(this.levelIndex, true);
  }

  public loadLevel(index: number, isRestart = false) {
    const clamped = Math.max(0, Math.min(LEVELS.length - 1, index));
    this.levelIndex = clamped;
    this.level = LEVELS[clamped];

    this.flags.clear();
    // Player already has the Coupling Iron from Car 02 onward
    const startsWithWeapon = clamped > 0;
    if (startsWithWeapon) {
      this.flags.add('coupling-iron');
    }

    this.player = {
      x: this.level.playerStartX,
      y: this.level.floorY - 94,
      w: 38,
      h: 94,
      vx: 0,
      vy: 0,
      facing: 1,
      onGround: true,
      hp: 3,
      maxHp: 3,
      invulnTimer: 0.6,
      attackTimer: 0,
      attackDuration: 0.24,
      attackCooldown: 0,
      attackHitIds: [],
      hasWeapon: startsWithWeapon,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      closeDodgeTimer: 0,
      hurtTimer: 0,
      animTime: 0,
      stepTimer: 0,
    };

    this.interactables = this.level.interactables.map((it) => ({ ...it, activated: false }));
    this.storyTriggers = this.level.storyTriggers.map((st) => ({ ...st, triggered: false }));
    this.particles = [];
    this.shockwaves = [];
    this.callouts = [];
    this.enemies = this.level.enemies.map((spec) => this.spawnEnemy(spec));

    this.cameraX = Math.max(
      0,
      Math.min(this.level.worldWidth - CANVAS_WIDTH, this.player.x - CANVAS_WIDTH * 0.35)
    );
    this.objective = this.level.objectiveDefault;
    this.whisperText = isRestart ? `${this.level.carNumber}: Try again — stay close, stay sharp.` : '';
    this.whisperTimer = isRestart ? 3.2 : 0;
    this.playerDead = false;
    this.deathTimer = 0;
    this.paused = false;
    this.hitstopTimer = 0;
    this.activeDoorId = null;
    this.doorOpenTimer = 0;
    this.railBumpTimer = 2.0;

    // Brief title card when entering a new car
    this.transitioning = !isRestart;
    this.transitionTimer = isRestart ? 0 : 1.75;
    this.transitionTitle = `${this.level.carNumber} · ${this.level.name}`;
    this.transitionSubtitle = this.level.subtitle;

    soundEngine.startTrainAmbience(0.65 + clamped * 0.35, this.level.hasTrainSway);
    if (clamped === 2 || clamped === 3) {
      soundEngine.playCreatureRoar(clamped === 3 ? 0.92 : 1.05);
    }

    this.emitHud(true);
  }

  private spawnEnemy(spec: LevelBlueprint['enemies'][number]): Enemy {
    const floorY = this.level.floorY;
    if (spec.kind === 'crawler') {
      return {
        id: spec.id,
        kind: 'crawler',
        x: spec.x,
        y: floorY - 46,
        w: 58,
        h: 46,
        vx: 0,
        vy: 0,
        facing: -1,
        hp: 3,
        maxHp: 3,
        state: 'patrol',
        stateTimer: 0.6,
        attackCooldown: 0.4,
        hitFlash: 0,
        animTime: 0,
        patrolMinX: spec.x - spec.patrolRadius,
        patrolMaxX: spec.x + spec.patrolRadius,
        attackHitDone: false,
      };
    }

    if (spec.kind === 'stalker') {
      return {
        id: spec.id,
        kind: 'stalker',
        x: spec.x,
        y: floorY - 156,
        w: 76,
        h: 156,
        vx: 0,
        vy: 0,
        facing: 1,
        hp: 999,
        maxHp: 999,
        state: 'chase',
        stateTimer: 0,
        attackCooldown: 1.0,
        hitFlash: 0,
        animTime: 0,
        patrolMinX: 0,
        patrolMaxX: this.level.worldWidth,
        attackHitDone: false,
        bossPhase: 1,
      };
    }

    if (spec.kind === 'boss') {
      return {
        id: spec.id,
        kind: 'boss',
        x: spec.x,
        y: floorY - 168,
        w: 84,
        h: 168,
        vx: 0,
        vy: 0,
        facing: -1,
        hp: 18,
        maxHp: 18,
        state: 'chase',
        stateTimer: 0.9,
        attackCooldown: 1.1,
        hitFlash: 0,
        animTime: 0,
        patrolMinX: 80,
        patrolMaxX: this.level.worldWidth - 160,
        attackHitDone: false,
        bossPhase: 1,
        attackPattern: 'swipe',
      };
    }

    // Hollow passenger
    return {
      id: spec.id,
      kind: 'hollow',
      x: spec.x,
      y: floorY - 98,
      w: 44,
      h: 98,
      vx: 0,
      vy: 0,
      facing: -1,
      hp: 4,
      maxHp: 4,
      state: 'patrol',
      stateTimer: 0.8,
      attackCooldown: 0.5,
      hitFlash: 0,
      animTime: 0,
      patrolMinX: spec.x - spec.patrolRadius,
      patrolMaxX: spec.x + spec.patrolRadius,
      attackHitDone: false,
    };
  }

  public update(dt: number, input: InputSnapshot, gamepadConnected: boolean) {
    if (input.pausePressed && !this.playerDead && !this.transitioning) {
      this.togglePause();
    }
    if (this.paused) return;

    this.time += dt;

    if (this.transitioning) {
      this.transitionTimer -= dt;
      if (this.transitionTimer <= 0) {
        this.transitioning = false;
        this.emitHud(true, gamepadConnected);
      }
      this.updateFlicker(dt);
      return;
    }

    // Short sliding-door transition when moving into the next car
    if (this.activeDoorId) {
      this.doorOpenTimer += dt;
      this.updateFlicker(dt);
      this.updateParticles(dt);
      if (this.doorOpenTimer >= this.doorOpenDuration) {
        this.activeDoorId = null;
        this.doorOpenTimer = 0;
        this.callbacks.onLevelComplete(this.levelIndex, {
          elapsedSeconds: this.elapsedSeconds,
          braveHits: this.braveHits,
          restarts: this.restarts,
        });
      }
      return;
    }

    // Periodic soft rail-joint jolt so moving train cars feel physically alive
    if (this.level.hasTrainSway) {
      this.railBumpTimer -= dt;
      if (this.railBumpTimer <= 0) {
        this.railBumpTimer = 2.0 + Math.random() * 1.4;
        this.triggerShake(1.8, 0.14);
      }
    }

    if (this.playerDead) {
      this.deathTimer -= dt;
      this.updateParticles(dt);
      if (this.deathTimer <= 0 || input.jumpPressed || input.interactPressed) {
        this.restartCurrentCar();
      }
      return;
    }

    this.elapsedSeconds += dt;

    // Brief hitstop freeze-frame on heavy close-quarters hits
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.updateShake(dt);
      return;
    }

    this.updateFlicker(dt);
    this.updateShake(dt);
    this.updatePlayer(dt, input);
    this.updateEnemies(dt);
    this.updateShockwaves(dt);
    this.updateInteractables(input);
    this.updateStoryTriggers(dt);
    this.updateParticles(dt);
    this.updateCallouts(dt);
    this.updateCamera(dt);

    this.hudThrottle -= dt;
    if (this.hudThrottle <= 0) {
      this.hudThrottle = 0.08;
      this.emitHud(false, gamepadConnected);
    }
  }

  private updateFlicker(dt: number) {
    this.flickerTimer -= dt;
    if (this.flickerTimer <= 0) {
      const intensity = this.level.flickerIntensity;
      const roll = Math.random();
      if (roll < intensity * 0.25) {
        this.flickerValue = 0.24 + Math.random() * 0.35;
        this.flickerTimer = 0.06 + Math.random() * 0.1;
      } else {
        this.flickerValue = 0.85 + Math.random() * 0.15;
        this.flickerTimer = 0.22 + Math.random() * 0.65;
      }
    }
  }

  private updateShake(dt: number) {
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }
  }

  private triggerShake(intensity: number, duration: number) {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  private updatePlayer(dt: number, input: InputSnapshot) {
    const p = this.player;
    p.animTime += dt;
    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.hurtTimer > 0) p.hurtTimer = Math.max(0, p.hurtTimer - dt);
    if (p.attackCooldown > 0) p.attackCooldown = Math.max(0, p.attackCooldown - dt);
    if (p.closeDodgeTimer > 0) p.closeDodgeTimer = Math.max(0, p.closeDodgeTimer - dt);

    // Horizontal movement
    const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (moveDir !== 0) {
      p.facing = moveDir as 1 | -1;
      const targetVx = moveDir * MOVE_SPEED;
      p.vx += (targetVx - p.vx) * Math.min(1, dt * 18);
    } else {
      p.vx *= Math.pow(0.001, dt);
      if (Math.abs(p.vx) < 8) p.vx = 0;
    }

    // Coyote time & jump buffer for responsive platforming
    if (p.onGround) {
      p.coyoteTimer = 0.11;
    } else {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    }

    if (input.jumpPressed) {
      p.jumpBufferTimer = 0.12;
    } else {
      p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
    }

    if (p.jumpBufferTimer > 0 && p.coyoteTimer > 0) {
      p.vy = JUMP_VELOCITY;
      p.onGround = false;
      p.coyoteTimer = 0;
      p.jumpBufferTimer = 0;
      soundEngine.playJump();
      this.spawnBurst(p.x + p.w / 2, p.y + p.h, 6, '#A89F91', 90);
    }

    // Variable jump height when releasing jump early
    if (!input.jumpHeld && p.vy < -260) {
      p.vy *= 0.84;
    }

    // Close-range Melee Attack (J / Attack button)
    if (input.attackPressed && p.attackCooldown <= 0) {
      if (!p.hasWeapon) {
        this.addCallout(p.x + p.w / 2, p.y - 12, 'FIND WEAPON', '#D4A359');
      } else {
        p.attackTimer = p.attackDuration;
        p.attackCooldown = 0.34;
        p.attackHitIds = [];
        // Slight forward step-in to reward aggressive close-quarters play
        p.vx += p.facing * 95;
        soundEngine.playSwing();
      }
    }

    if (p.attackTimer > 0) {
      p.attackTimer = Math.max(0, p.attackTimer - dt);
      this.resolvePlayerAttackHitbox();
    }

    // Apply gravity & integrate X/Y with platform collisions
    p.vy = Math.min(980, p.vy + GRAVITY * dt);

    const prevBottom = p.y + p.h;
    p.x += p.vx * dt;
    p.x = Math.max(24, Math.min(this.level.worldWidth - p.w - 24, p.x));

    // Horizontal solid obstacles (except catwalks which are jump-through)
    for (const plat of this.level.platforms) {
      if (plat.kind === 'catwalk') continue;
      if (rectsOverlap(p.x, p.y + 8, p.w, p.h - 14, plat.x, plat.y + 10, plat.w, plat.h - 10)) {
        if (p.vx > 0) {
          p.x = plat.x - p.w;
          p.vx = 0;
        } else if (p.vx < 0) {
          p.x = plat.x + plat.w;
          p.vx = 0;
        }
      }
    }

    p.y += p.vy * dt;
    p.onGround = false;

    // Ceiling clamp
    if (p.y < this.level.ceilingY + 4) {
      p.y = this.level.ceilingY + 4;
      if (p.vy < 0) p.vy = 0;
    }

    // Land on platforms
    if (p.vy >= 0) {
      for (const plat of this.level.platforms) {
        const horizOverlap = p.x + p.w - 4 > plat.x && p.x + 4 < plat.x + plat.w;
        if (horizOverlap && prevBottom <= plat.y + 14 && p.y + p.h >= plat.y) {
          p.y = plat.y - p.h;
          p.vy = 0;
          p.onGround = true;
          break;
        }
      }
    }

    // Floor collision
    if (p.y + p.h >= this.level.floorY) {
      p.y = this.level.floorY - p.h;
      p.vy = 0;
      p.onGround = true;
    }

    // Close-range jump interaction: vaulting close over an enemy primes BRAVE HIT, and landing closely on a low/staggered enemy delivers a close-range STOMP stagger!
    if (!p.onGround) {
      const pcx = p.x + p.w / 2;
      for (const enemy of this.enemies) {
        if (enemy.state === 'dead') continue;
        const ecx = enemy.x + enemy.w / 2;
        const distX = Math.abs(pcx - ecx);
        if (distX < 62 && p.y + p.h < enemy.y + 28 && p.y + p.h > enemy.y - 75) {
          if (p.closeDodgeTimer <= 0.1) {
            p.closeDodgeTimer = 0.85;
            this.addCallout(pcx, p.y - 16, 'CLOSE CALL!', '#D4A359');
          }
        }
        // Close-range jump stomp only connects right on top of enemy (up close!)
        if (
          p.vy > 140 &&
          distX < 46 &&
          p.y + p.h >= enemy.y &&
          p.y + p.h <= enemy.y + 34 &&
          (enemy.kind === 'crawler' || enemy.state === 'stagger' || enemy.state === 'recover')
        ) {
          p.vy = -490;
          p.invulnTimer = Math.max(p.invulnTimer, 0.35);
          p.closeDodgeTimer = 0.9;
          this.damageEnemy(enemy, 1, true, 'CLOSE STOMP!');
        }
      }
    }

    // Footstep sound
    if (p.onGround && Math.abs(p.vx) > 90) {
      p.stepTimer -= dt;
      if (p.stepTimer <= 0) {
        p.stepTimer = 0.28;
        soundEngine.playFootstep();
      }
    }
  }

  private resolvePlayerAttackHitbox() {
    const p = this.player;
    // Active frames of the swing
    const progress = 1 - p.attackTimer / p.attackDuration;
    if (progress < 0.14 || progress > 0.82) return;

    // Deliberately SHORT close-range hitbox (~78px in front) so players MUST step in close!
    const reach = 78;
    const hitX = p.facing === 1 ? p.x + p.w - 6 : p.x - reach + 6;
    const hitY = p.y + 6;
    const hitW = reach;
    const hitH = p.h - 10;

    for (const enemy of this.enemies) {
      if (enemy.state === 'dead') continue;
      if (p.attackHitIds.includes(enemy.id)) continue;

      if (rectsOverlap(hitX, hitY, hitW, hitH, enemy.x, enemy.y, enemy.w, enemy.h)) {
        p.attackHitIds.push(enemy.id);
        const pcx = p.x + p.w / 2;
        const ecx = enemy.x + enemy.w / 2;
        const centerDist = Math.abs(pcx - ecx);

        // Reward bravery: point-blank strike (< 84px center distance), interrupting windup, or right after close jump!
        const isBrave =
          centerDist < 86 ||
          p.closeDodgeTimer > 0 ||
          enemy.state === 'windup' ||
          enemy.state === 'recover';

        const dmg = isBrave ? 2 : 1;
        if (isBrave) {
          this.braveHits += 1;
          p.closeDodgeTimer = 0;
          // Reward brave strike with brief defensive grace so trading up close feels great
          p.invulnTimer = Math.max(p.invulnTimer, 0.28);
        }
        this.damageEnemy(enemy, dmg, isBrave, isBrave ? 'BRAVE HIT!' : 'HIT');
      }
    }
  }

  private damageEnemy(enemy: Enemy, dmg: number, brave: boolean, label: string) {
    enemy.hitFlash = 0.15;
    soundEngine.playHit(brave);
    triggerHaptic(brave ? [24, 18, 30] : 14);
    this.hitstopTimer = brave ? 0.06 : 0.03;
    this.triggerShake(brave ? 8 : 4, brave ? 0.18 : 0.1);

    const sparkX = enemy.x + enemy.w / 2;
    const sparkY = enemy.y + enemy.h * 0.42;
    this.spawnBurst(sparkX, sparkY, brave ? 14 : 7, brave ? '#F5C563' : '#EAE4D9', brave ? 260 : 170);
    this.addCallout(sparkX, enemy.y - 14, label, brave ? '#F5C563' : '#EAE4D9');

    if (enemy.kind === 'stalker') {
      // Car 3 Stalker cannot be permanently killed, but brave close hits knock it back & stagger it!
      enemy.state = 'stagger';
      enemy.stateTimer = brave ? 2.4 : 1.4;
      enemy.vx = this.player.facing * (brave ? 260 : 150);
      soundEngine.playCreatureRoar(1.18);
      return;
    }

    enemy.hp -= dmg;
    const knockDir = this.player.facing;

    if (enemy.kind === 'boss') {
      const prevPhase = enemy.bossPhase ?? 1;
      const newPhase: 1 | 2 | 3 = enemy.hp <= 6 ? 3 : enemy.hp <= 12 ? 2 : 1;

      if (enemy.hp <= 0) {
        enemy.state = 'dead';
        this.flags.add('boss-defeated');
        this.objective = 'Pull the red Emergency Brake at the front of the car!';
        this.whisperText = 'The Creature dissolves into black ash. Pull the Emergency Brake!';
        this.whisperTimer = 4.5;
        this.triggerShake(16, 0.55);
        soundEngine.playCreatureRoar(0.68);
        this.spawnBurst(sparkX, sparkY, 42, '#DC2626', 340);
        this.spawnBurst(sparkX, sparkY, 30, '#EAE4D9', 260);
        this.emitHud(true);
        return;
      }

      if (newPhase > prevPhase) {
        enemy.bossPhase = newPhase;
        enemy.state = 'roar';
        enemy.stateTimer = 0.95;
        enemy.vx = -knockDir * 120;
        this.triggerShake(12, 0.42);
        soundEngine.playCreatureRoar(newPhase === 3 ? 1.24 : 1.08);
        this.whisperText =
          newPhase === 2
            ? 'Phase 2 — The boiler spikes red. The Creature moves faster!'
            : 'Phase 3 — Frenzied hunt! Jump its shockwave and strike close!';
        this.whisperTimer = 3.8;
        this.spawnBurst(sparkX, sparkY, 22, '#DC2626', 280);
        this.emitHud(true);
        return;
      }

      // Interrupt windup if hit with a brave close-range strike!
      if (brave && (enemy.state === 'windup' || enemy.state === 'recover')) {
        enemy.state = 'stagger';
        enemy.stateTimer = 0.65;
        enemy.vx = knockDir * 130;
      } else {
        enemy.vx = knockDir * 70;
      }
      this.emitHud(true);
      return;
    }

    // Regular enemies (Hollow & Crawler)
    if (enemy.hp <= 0) {
      enemy.state = 'dead';
      this.spawnBurst(sparkX, sparkY, 18, '#1E1B18', 220);
      this.spawnBurst(sparkX, sparkY, 10, '#DC2626', 180);
    } else {
      enemy.state = 'stagger';
      enemy.stateTimer = brave ? 0.62 : 0.36;
      enemy.vx = knockDir * (brave ? 220 : 120);
    }
  }

  private updateEnemies(dt: number) {
    const p = this.player;
    const pcx = p.x + p.w / 2;

    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      e.animTime += dt;
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.attackCooldown > 0) e.attackCooldown = Math.max(0, e.attackCooldown - dt);

      const ecx = e.x + e.w / 2;
      const dx = pcx - ecx;
      const absDx = Math.abs(dx);

      if (e.kind === 'hollow') {
        this.updateHollowAI(e, dt, dx, absDx);
      } else if (e.kind === 'crawler') {
        this.updateCrawlerAI(e, dt, dx, absDx);
      } else if (e.kind === 'stalker') {
        this.updateStalkerAI(e, dt, dx, absDx);
      } else if (e.kind === 'boss') {
        this.updateBossAI(e, dt, dx, absDx);
      }

      // Gravity for grounded enemies
      if (e.kind === 'crawler' || e.kind === 'hollow') {
        e.vy += GRAVITY * dt;
        e.y += e.vy * dt;
        if (e.y + e.h >= this.level.floorY) {
          e.y = this.level.floorY - e.h;
          e.vy = 0;
        }
      }

      e.x += e.vx * dt;
      e.x = Math.max(30, Math.min(this.level.worldWidth - e.w - 30, e.x));
    }
  }

  private updateHollowAI(e: Enemy, dt: number, dx: number, absDx: number) {
    e.stateTimer -= dt;
    if (e.state === 'stagger') {
      e.vx *= Math.pow(0.02, dt);
      if (e.stateTimer <= 0) e.state = 'chase';
      return;
    }

    if (e.state === 'windup') {
      e.vx = 0;
      if (e.stateTimer <= 0) {
        e.state = 'attack';
        e.stateTimer = 0.22;
        e.attackHitDone = false;
        e.vx = e.facing * 260;
      }
      return;
    }

    if (e.state === 'attack') {
      e.vx *= Math.pow(0.08, dt);
      if (!e.attackHitDone && this.checkEnemyMeleeHit(e, 58)) {
        e.attackHitDone = true;
        this.damagePlayer(e.facing);
      }
      if (e.stateTimer <= 0) {
        e.state = 'recover';
        e.stateTimer = 0.55;
        e.attackCooldown = 0.9;
      }
      return;
    }

    if (e.state === 'recover') {
      e.vx = 0;
      if (e.stateTimer <= 0) e.state = 'chase';
      return;
    }

    // Detect & chase player within 420px
    if (absDx < 420) {
      e.facing = dx >= 0 ? 1 : -1;
      if (absDx < 76 && e.attackCooldown <= 0) {
        e.state = 'windup';
        e.stateTimer = 0.44;
      } else {
        e.state = 'chase';
        e.vx = e.facing * 125;
      }
    } else {
      e.state = 'patrol';
      if (e.x <= e.patrolMinX) e.facing = 1;
      if (e.x >= e.patrolMaxX) e.facing = -1;
      e.vx = e.facing * 58;
    }
  }

  private updateCrawlerAI(e: Enemy, dt: number, dx: number, absDx: number) {
    e.stateTimer -= dt;
    if (e.state === 'stagger') {
      e.vx *= Math.pow(0.03, dt);
      if (e.stateTimer <= 0) e.state = 'chase';
      return;
    }

    if (e.state === 'windup') {
      e.vx = 0;
      if (e.stateTimer <= 0) {
        e.state = 'leap';
        e.stateTimer = 0.42;
        e.attackHitDone = false;
        e.vx = e.facing * 355;
        e.vy = -340;
      }
      return;
    }

    if (e.state === 'leap') {
      if (!e.attackHitDone && this.checkEnemyMeleeHit(e, 34)) {
        e.attackHitDone = true;
        this.damagePlayer(e.facing);
      }
      if (e.stateTimer <= 0 && e.y + e.h >= this.level.floorY - 2) {
        e.state = 'recover';
        e.stateTimer = 0.55;
        e.attackCooldown = 1.0;
        e.vx = 0;
      }
      return;
    }

    if (e.state === 'recover') {
      e.vx *= Math.pow(0.02, dt);
      if (e.stateTimer <= 0) e.state = 'chase';
      return;
    }

    if (absDx < 460) {
      e.facing = dx >= 0 ? 1 : -1;
      if (absDx < 150 && e.attackCooldown <= 0) {
        e.state = 'windup';
        e.stateTimer = 0.38;
      } else {
        e.state = 'chase';
        e.vx = e.facing * 180;
      }
    } else {
      e.state = 'patrol';
      if (e.x <= e.patrolMinX) e.facing = 1;
      if (e.x >= e.patrolMaxX) e.facing = -1;
      e.vx = e.facing * 90;
    }
  }

  private updateStalkerAI(e: Enemy, dt: number, dx: number, absDx: number) {
    // Car 3 Sleeper Corridor Stalker: relentlessly closes distance from behind, can be staggered up close!
    e.stateTimer -= dt;
    e.facing = dx >= 0 ? 1 : -1;

    if (e.state === 'stagger') {
      e.vx *= Math.pow(0.04, dt);
      if (e.stateTimer <= 0) {
        e.state = 'chase';
      }
      return;
    }

    if (e.state === 'windup') {
      e.vx = e.facing * 50;
      if (e.stateTimer <= 0) {
        e.state = 'attack';
        e.stateTimer = 0.25;
        e.attackHitDone = false;
        e.vx = e.facing * 360;
      }
      return;
    }

    if (e.state === 'attack') {
      e.vx *= Math.pow(0.08, dt);
      if (!e.attackHitDone && this.checkEnemyMeleeHit(e, 74)) {
        e.attackHitDone = true;
        this.damagePlayer(e.facing);
      }
      if (e.stateTimer <= 0) {
        e.state = 'recover';
        e.stateTimer = 0.65;
        e.attackCooldown = 1.1;
      }
      return;
    }

    if (e.state === 'recover') {
      e.vx = 0;
      if (e.stateTimer <= 0) e.state = 'chase';
      return;
    }

    // Rubber-band slightly if far behind so tension stays palpable without being unfair
    const chaseSpeed = absDx > 520 ? 270 : 196;
    e.vx = e.facing * chaseSpeed;

    if (absDx < 96 && e.attackCooldown <= 0) {
      e.state = 'windup';
      e.stateTimer = 0.42;
    }
  }

  private updateBossAI(e: Enemy, dt: number, dx: number, absDx: number) {
    const phase = e.bossPhase ?? 1;
    // Each phase visibly accelerates speed, windup, and recovery!
    const speedMult = phase === 1 ? 1.0 : phase === 2 ? 1.32 : 1.62;
    const windupTime = phase === 1 ? 0.52 : phase === 2 ? 0.39 : 0.3;
    const recoverTime = phase === 1 ? 0.85 : phase === 2 ? 0.62 : 0.48;

    e.stateTimer -= dt;

    if (e.state === 'roar') {
      e.vx *= Math.pow(0.05, dt);
      if (e.stateTimer <= 0) {
        e.state = 'chase';
        e.attackCooldown = 0.4;
      }
      return;
    }

    if (e.state === 'stagger') {
      e.vx *= Math.pow(0.03, dt);
      if (e.stateTimer <= 0) {
        e.state = 'chase';
        e.attackCooldown = 0.45;
      }
      return;
    }

    if (e.state === 'windup') {
      e.vx *= Math.pow(0.04, dt);
      if (e.stateTimer <= 0) {
        e.state = 'attack';
        e.attackHitDone = false;
        e.didShockwave = false;
        if (e.attackPattern === 'lunge') {
          e.stateTimer = 0.32;
          e.vx = e.facing * (440 * speedMult);
        } else if (e.attackPattern === 'shockwave') {
          e.stateTimer = 0.34;
          e.vx = 0;
          this.spawnBossShockwave(e);
        } else {
          e.stateTimer = 0.25;
          e.vx = e.facing * (250 * speedMult);
        }
      }
      return;
    }

    if (e.state === 'attack') {
      e.vx *= Math.pow(0.14, dt);
      if (!e.attackHitDone && this.checkEnemyMeleeHit(e, 78)) {
        e.attackHitDone = true;
        this.damagePlayer(e.facing);
      }
      if (e.stateTimer <= 0) {
        e.state = 'recover';
        e.stateTimer = recoverTime;
        e.attackCooldown = phase === 1 ? 0.9 : phase === 2 ? 0.62 : 0.42;
      }
      return;
    }

    if (e.state === 'recover') {
      e.vx *= Math.pow(0.04, dt);
      if (e.stateTimer <= 0) {
        e.state = 'chase';
      }
      return;
    }

    // Chase & select pattern
    e.facing = dx >= 0 ? 1 : -1;
    e.vx = e.facing * (185 * speedMult);

    if (e.attackCooldown <= 0) {
      if (absDx < 115) {
        e.attackPattern = 'swipe';
        e.state = 'windup';
        e.stateTimer = windupTime;
      } else if (absDx < 320) {
        e.attackPattern = phase >= 2 && Math.random() < 0.42 ? 'shockwave' : 'lunge';
        e.state = 'windup';
        e.stateTimer = windupTime * (e.attackPattern === 'shockwave' ? 1.15 : 1.0);
      } else if (phase === 3 && Math.random() < 0.5) {
        e.attackPattern = 'shockwave';
        e.state = 'windup';
        e.stateTimer = windupTime * 1.1;
      }
    }
  }

  private spawnBossShockwave(boss: Enemy) {
    const phase = boss.bossPhase ?? 2;
    const speed = phase === 3 ? 520 : 410;
    this.triggerShake(10, 0.25);
    soundEngine.playCreatureRoar(1.12);
    // Low wave on the floor that rewards jumping closely over it to punish the boss!
    this.shockwaves.push({
      x: boss.x + boss.w / 2 + boss.facing * 32,
      y: this.level.floorY,
      vx: boss.facing * speed,
      radius: 34,
      life: 1.4,
      maxLife: 1.4,
      hitPlayer: false,
    });
  }

  private updateShockwaves(dt: number) {
    const p = this.player;
    const pcx = p.x + p.w / 2;
    const pBottom = p.y + p.h;

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.x += sw.vx * dt;
      sw.life -= dt;
      if (sw.life <= 0 || sw.x < 0 || sw.x > this.level.worldWidth) {
        this.shockwaves.splice(i, 1);
        continue;
      }

      if (!sw.hitPlayer) {
        const distX = Math.abs(pcx - sw.x);
        if (distX < sw.radius + 10) {
          if (pBottom > sw.y - sw.radius + 6) {
            sw.hitPlayer = true;
            this.damagePlayer(sw.vx >= 0 ? 1 : -1);
          } else if (pBottom < sw.y - sw.radius + 6 && p.closeDodgeTimer <= 0.1) {
            // Jumping cleanly over the shockwave primes a BRAVE HIT!
            p.closeDodgeTimer = 0.9;
            this.addCallout(pcx, p.y - 16, 'CLOSE CALL!', '#D4A359');
          }
        }
      }
    }
  }

  private checkEnemyMeleeHit(e: Enemy, reach: number): boolean {
    const p = this.player;
    const hitX = e.facing === 1 ? e.x + e.w * 0.45 : e.x + e.w * 0.55 - reach;
    const hitY = e.y + 8;
    const hitH = e.h - 10;
    return rectsOverlap(hitX, hitY, reach, hitH, p.x + 4, p.y + 6, p.w - 8, p.h - 8);
  }

  private damagePlayer(knockDir: 1 | -1) {
    const p = this.player;
    if (p.invulnTimer > 0 || this.playerDead) return;

    p.hp = Math.max(0, p.hp - 1);
    p.invulnTimer = 1.15;
    p.hurtTimer = 0.35;
    p.vx = knockDir * 290;
    p.vy = -260;

    soundEngine.playPlayerHurt();
    triggerHaptic([45, 30, 55]);
    this.triggerShake(12, 0.28);
    this.spawnBurst(p.x + p.w / 2, p.y + p.h * 0.45, 16, '#DC2626', 230);
    this.addCallout(p.x + p.w / 2, p.y - 14, '-1 HP', '#EF4444');

    if (p.hp <= 0) {
      this.playerDead = true;
      this.deathTimer = 2.0;
      this.whisperText = '3 hits taken — restarting this car...';
      this.whisperTimer = 2.0;
    }

    this.emitHud(true);
  }

  private updateInteractables(input: InputSnapshot) {
    const p = this.player;
    const pcx = p.x + p.w / 2;
    let nearest: Interactable | null = null;
    let bestDist = 110;

    for (const item of this.interactables) {
      if (item.activated) continue;
      const dist = Math.abs(pcx - (item.x + item.w / 2));
      if (dist < bestDist) {
        bestDist = dist;
        nearest = item;
      }
    }

    this.interactPrompt = nearest ? nearest.prompt : null;

    if (nearest && input.interactPressed) {
      if (nearest.requires && !this.flags.has(nearest.requires)) {
        this.whisperText = nearest.lockedMessage ?? 'Locked.';
        this.whisperTimer = 2.6;
        this.addCallout(nearest.x + nearest.w / 2, nearest.y - 20, 'LOCKED', '#EF4444');
        soundEngine.playFootstep();
        this.emitHud(true);
        return;
      }

      nearest.activated = true;
      this.flags.add(nearest.id);
      soundEngine.playInteract();

      if (nearest.kind === 'weapon') {
        p.hasWeapon = true;
        this.objective = 'Test the iron on the shadow ahead, then board Nightline 05';
        this.whisperText = 'Coupling Iron equipped. Step close and press J to strike.';
        this.whisperTimer = 3.5;
        this.addCallout(p.x + p.w / 2, p.y - 20, 'COUPLING IRON', '#D4A359');
      } else if (nearest.kind === 'breaker') {
        this.objective = 'Power restored — reach the Car 03 vestibule door';
        this.whisperText = 'Emergency circuit engaged. The forward bulkhead unlocked.';
        this.whisperTimer = 3.2;
        this.addCallout(nearest.x + nearest.w / 2, nearest.y - 20, 'POWER ON', '#22C55E');
      } else if (nearest.kind === 'lever') {
        this.objective = 'Seal released — sprint through the Engine Bulkhead!';
        this.whisperText = 'Bulkhead unlocked! Do not look back!';
        this.whisperTimer = 3.0;
        this.addCallout(nearest.x + nearest.w / 2, nearest.y - 20, 'SEAL OPEN', '#22C55E');
      } else if (nearest.kind === 'door') {
        // Slide the vestibule door open with pneumatic hiss & short transition before next car
        this.activeDoorId = nearest.id;
        this.doorOpenTimer = 0;
        this.player.vx = 0;
        this.triggerShake(3.2, 0.25);
        soundEngine.playDoorSlide();
      } else if (nearest.kind === 'brake') {
        soundEngine.playVictoryChord();
        this.callbacks.onLevelComplete(this.levelIndex, {
          elapsedSeconds: this.elapsedSeconds,
          braveHits: this.braveHits,
          restarts: this.restarts,
        });
      }

      this.emitHud(true);
    }
  }

  private updateStoryTriggers(dt: number) {
    if (this.whisperTimer > 0) {
      this.whisperTimer = Math.max(0, this.whisperTimer - dt);
      if (this.whisperTimer === 0) {
        this.whisperText = '';
      }
    }

    for (const trig of this.storyTriggers) {
      if (!trig.triggered && this.player.x >= trig.x) {
        trig.triggered = true;
        this.whisperText = trig.text;
        this.whisperTimer = 4.6;
        this.emitHud(true);
      }
    }
  }

  private spawnBurst(x: number, y: number, count: number, color: string, speed: number) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const mag = (0.35 + Math.random() * 0.65) * speed;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * mag,
        vy: Math.sin(angle) * mag - 60,
        size: 2 + Math.random() * 3.5,
        life: 0.25 + Math.random() * 0.35,
        maxLife: 0.6,
        color,
        alpha: 0.9,
        gravity: 480,
      });
    }
  }

  private addCallout(x: number, y: number, text: string, color: string) {
    this.callouts.push({
      x,
      y,
      text,
      color,
      life: 0.85,
      maxLife: 0.85,
    });
  }

  private updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      if (p.gravity) p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  private updateCallouts(dt: number) {
    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      c.life -= dt;
      c.y -= 36 * dt;
      if (c.life <= 0) {
        this.callouts.splice(i, 1);
      }
    }
  }

  private updateCamera(dt: number) {
    const targetX = Math.max(
      0,
      Math.min(
        this.level.worldWidth - CANVAS_WIDTH,
        this.player.x + this.player.facing * 90 - CANVAS_WIDTH * 0.42
      )
    );
    this.cameraX += (targetX - this.cameraX) * Math.min(1, dt * 6.5);
  }

  public render(ctx: CanvasRenderingContext2D) {
    const boss = this.enemies.find((e) => e.kind === 'boss' && e.state !== 'dead');
    const shakeX =
      this.shakeTimer > 0 ? (Math.random() * 2 - 1) * this.shakeIntensity * (this.shakeTimer * 4) : 0;
    const shakeY =
      this.shakeTimer > 0 ? (Math.random() * 2 - 1) * this.shakeIntensity * (this.shakeTimer * 4) : 0;

    renderGameScene(ctx, {
      level: this.level,
      assets: this.assets,
      cameraX: this.cameraX,
      time: this.time,
      flickerValue: this.flickerValue,
      shakeX,
      shakeY,
      player: this.player,
      enemies: this.enemies,
      interactables: this.interactables,
      particles: this.particles,
      shockwaves: this.shockwaves,
      callouts: this.callouts,
      bossPhase: boss?.bossPhase ?? 1,
      activeDoorId: this.activeDoorId,
      doorOpenProgress: this.activeDoorId
        ? Math.min(1, this.doorOpenTimer / this.doorOpenDuration)
        : 0,
    });
  }

  private emitHud(force = false, gamepadConnected = false) {
    if (!force && this.hudThrottle > 0) return;
    const boss = this.enemies.find((e) => e.kind === 'boss' && e.state !== 'dead');
    this.callbacks.onHudUpdate({
      levelIndex: this.levelIndex,
      carNumber: this.level.carNumber,
      levelName: this.level.name,
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      objective: this.objective,
      whisperText: this.whisperText,
      interactPrompt: this.interactPrompt,
      bossActive: Boolean(boss),
      bossHp: boss?.hp ?? 0,
      bossMaxHp: boss?.maxHp ?? 18,
      bossPhase: boss?.bossPhase ?? 1,
      braveHits: this.braveHits,
      elapsedSeconds: this.elapsedSeconds,
      playerDead: this.playerDead,
      paused: this.paused,
      gamepadConnected,
      transitioning: this.transitioning,
      transitionTitle: this.transitionTitle,
      transitionSubtitle: this.transitionSubtitle,
    });
  }
}
