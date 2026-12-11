export type MissionPhase =
  | 'READY'
  | 'WAVE1_DEFEND_A'
  | 'TRANSPORT_TO_B'
  | 'WAVE2_DEFEND_B'
  | 'STAGE_COMBAT'
  | 'BOSS'
  | 'VICTORY'
  | 'DEFEAT';

export type DefeatReason = 'NONE' | 'PLAYER_DOWN' | 'RELAY_DESTROYED';

export type QualityLevel = 'high' | 'low';

export type RelayState = 'DEPLOYED_A' | 'CARRIED' | 'DROPPED' | 'DEPLOYED_B';

export type BossState = 'IDLE_HORIZON' | 'ADVANCING' | 'TELEGRAPH' | 'SHOCKWAVE' | 'VULNERABLE' | 'DEFEATED';

export type RelayPromptAction = 'NONE' | 'PICKUP' | 'DROP' | 'INSTALL_B';

export type BiomeType =
  | 'street'
  | 'arctic'
  | 'canyon'
  | 'harbor'
  | 'foundry'
  | 'biodome'
  | 'skybridge'
  | 'metro'
  | 'desert'
  | 'orbital'
  | 'crystal'
  | 'labyrinth';

import type { WeaponLoadout } from './customization';
import type { InventorySnapshot } from './inventory';

export interface HudSnapshot {
  levelId: string;
  levelIndex: number; // 1..11
  totalLevels: number;
  levelName: string;
  levelSubtitle: string;
  levelModifier: string;
  phase: MissionPhase;
  defeatReason: DefeatReason;
  paused: boolean;
  inventoryOpen: boolean;
  waveNumber: number;
  totalWaves: number;
  powerLevel: number;
  activeStationsCount: number;
  objectiveTitle: string;
  objectiveDetail: string;
  statusBanner: string;
  playerHp: number;
  playerMaxHp: number;
  playerEnergy: number; // 0..100 PUBG-style boost gauge
  energySpeedBoost: boolean;
  playerShield: number;
  playerMaxShield: number;
  shieldActive: boolean;
  shieldRecharging: boolean;
  shieldBroken: boolean;
  shieldFlash: number;
  loadout: WeaponLoadout;
  inventory: InventorySnapshot;
  relayHp: number;
  relayMaxHp: number;
  relayCharge: number; // 0..100
  relayState: RelayState;
  inRelayRing: boolean;
  relayPrompt: RelayPromptAction;
  relayPromptHint: string;
  dashCooldownRatio: number; // 0 = ready, 1 = just used
  canFire: boolean;
  canDash: boolean;
  canShield: boolean;
  enemiesRemaining: number;
  enemiesDefeated: number;
  completedWaves: number;
  bossActive: boolean;
  bossName: string;
  bossHp: number;
  bossMaxHp: number;
  bossState: BossState;
  bossCoreOpen: boolean;
  hitMarkerTimer: number;
  hitMarkerCrit: boolean;
  damageFlash: number;
  pointerLocked: boolean;
  isTouchDevice: boolean;
  quality: QualityLevel;
  muted: boolean;
  elapsedSeconds: number;
  // Multiplayer & Dynamic Difficulty Scaling
  multiplayerActive: boolean;
  roomCode: string;
  squadCount: number;
  difficultyMult: number;
  difficultyLabel: string;
  squadMembers: Array<{
    uid: string;
    displayName: string;
    level: number;
    hp: number;
    maxHp: number;
    shield: number;
    maxShield: number;
    helmetTier: number;
    vestTier: number;
    alive: boolean;
    x: number;
    z: number;
    slotIndex: number;
  }>;
  // Compact Minimap Radar Telemetry
  minimap: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    playerX: number;
    playerZ: number;
    playerYaw: number;
    relayX: number;
    relayZ: number;
    socketAX: number;
    socketAZ: number;
    socketBX: number;
    socketBZ: number;
    enemies: Array<{ x: number; z: number; isBoss?: boolean }>;
    lootSpots: Array<{ x: number; z: number; tier: number }>;
    stations: Array<{ x: number; z: number; kind: 'heal' | 'power' }>;
    walls: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }>;
  };
}

export interface AABB {
  id: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  blocksSight: boolean;
  blocksCamera: boolean;
}

export interface EnemySpawnSpec {
  type: 'walker' | 'scout';
  x: number;
  z: number;
  delay: number;
}

export interface LevelConfig {
  id: string;
  index: number;
  name: string;
  subtitle: string;
  biome: BiomeType;
  themeColor: string;
  description: string;
  modifierLabel: string;
  arena: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  };
  sockets: {
    A: { x: number; z: number };
    B: { x: number; z: number };
  };
  playerStart: { x: number; z: number };
  sky: {
    top: string;
    mid: string;
    horizon: string;
    ground: string;
    sunColor: string;
    bgHex: number;
    fogHex: number;
    fogNear: number;
    fogFar: number;
    style: 'sunset' | 'polar' | 'mars' | 'night' | 'volcanic' | 'biodome' | 'sky' | 'tunnel' | 'desert' | 'space' | 'aurora';
  };
  lighting: {
    hemiSky: number;
    hemiGround: number;
    hemiIntensity: number;
    keyColor: number;
    keyIntensity: number;
    keyOffset: [number, number, number];
    rimColor: number;
    rimIntensity: number;
    rimPos: [number, number, number];
  };
  bossTheme: {
    name: string;
    armorHex: number;
    accentHex: number;
    coreHex: number;
    coreEmissiveHex: number;
  };
  modifiers: {
    moveSpeedMult: number;
    dashCooldownMult: number;
    chargeRateMult: number;
    enemyHpMult: number;
    bossHpMult: number;
    bossShockwaveRadiusMult: number;
    lowFriction?: boolean;
  };
  colliders: AABB[];
  waves: {
    wave1: EnemySpawnSpec[];
    wave2Transit: EnemySpawnSpec[];
    wave2DefendB: EnemySpawnSpec[];
  };
}
