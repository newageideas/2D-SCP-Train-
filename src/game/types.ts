export type ScreenState = 'TITLE' | 'PLAYING' | 'EMAIL_GATE' | 'VICTORY';

export type AssetKey =
  | 'exterior'
  | 'passenger'
  | 'lounge'
  | 'sleeper'
  | 'haunted'
  | 'engine'
  | 'cab';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Platform extends Rect {
  kind: 'crate' | 'bar' | 'step' | 'bench' | 'catwalk';
  label?: string;
}

export interface Interactable {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'weapon' | 'lever' | 'door' | 'breaker' | 'brake';
  prompt: string;
  activated: boolean;
  requires?: string;
  lockedMessage?: string;
}

export type EnemyKind = 'hollow' | 'crawler' | 'stalker' | 'boss';

export interface Enemy {
  id: string;
  kind: EnemyKind;
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  state:
    | 'idle'
    | 'patrol'
    | 'chase'
    | 'windup'
    | 'attack'
    | 'recover'
    | 'stagger'
    | 'leap'
    | 'roar'
    | 'dead';
  stateTimer: number;
  attackCooldown: number;
  hitFlash: number;
  animTime: number;
  patrolMinX: number;
  patrolMaxX: number;
  attackHitDone: boolean;
  bossPhase?: 1 | 2 | 3;
  attackPattern?: 'swipe' | 'lunge' | 'pounce' | 'shockwave';
  didShockwave?: boolean;
}

export interface Shockwave {
  x: number;
  y: number;
  vx: number;
  radius: number;
  life: number;
  maxLife: number;
  hitPlayer: boolean;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  alpha: number;
  gravity?: number;
}

export interface FloatingCallout {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface StoryTrigger {
  id: string;
  x: number;
  text: string;
  triggered: boolean;
}

export interface LevelBlueprint {
  index: number; // 0..3
  carNumber: string;
  name: string;
  subtitle: string;
  worldWidth: number;
  floorY: number;
  ceilingY: number;
  bgPrimary: AssetKey;
  bgSecondary: AssetKey;
  ambientDarkness: number; // 0..1
  tintColor: string;
  flickerIntensity: number; // 0..1
  hasRain: boolean;
  hasTrainSway: boolean;
  hasSteam: boolean;
  playerStartX: number;
  platforms: Platform[];
  interactables: Interactable[];
  enemies: Array<{
    id: string;
    kind: EnemyKind;
    x: number;
    patrolRadius: number;
  }>;
  storyTriggers: Array<{ id: string; x: number; text: string }>;
  objectiveDefault: string;
  tutorialHints?: Array<{ x: number; text: string }>;
}

export interface Player {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  onGround: boolean;
  hp: number;
  maxHp: number;
  invulnTimer: number;
  attackTimer: number;
  attackDuration: number;
  attackCooldown: number;
  attackHitIds: string[];
  hasWeapon: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  closeDodgeTimer: number; // grants brave bonus when attacking right after close jump/dodge
  hurtTimer: number;
  animTime: number;
  stepTimer: number;
}

export interface InputSnapshot {
  left: boolean;
  right: boolean;
  jumpPressed: boolean;
  jumpHeld: boolean;
  attackPressed: boolean;
  interactPressed: boolean;
  pausePressed: boolean;
}

export interface HudSnapshot {
  levelIndex: number;
  carNumber: string;
  levelName: string;
  hp: number;
  maxHp: number;
  objective: string;
  whisperText: string;
  interactPrompt: string | null;
  bossActive: boolean;
  bossHp: number;
  bossMaxHp: number;
  bossPhase: 1 | 2 | 3;
  braveHits: number;
  elapsedSeconds: number;
  playerDead: boolean;
  paused: boolean;
  gamepadConnected: boolean;
  transitioning: boolean;
  transitionTitle: string;
  transitionSubtitle: string;
}

export interface RunStats {
  elapsedSeconds: number;
  braveHits: number;
  restarts: number;
}
