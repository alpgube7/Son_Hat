import type { AABB, EnemySpawnSpec, QualityLevel } from './types';

export const MISSION_CONFIG = {
  arena: {
    minX: -10.4,
    maxX: 10.4,
    minZ: -44,
    maxZ: 30,
    streetWidth: 22,
    streetLength: 180,
  },
  sockets: {
    A: { x: -1.4, z: 18.5, radius: 2.3 },
    B: { x: 0.6, z: -9.5, radius: 2.5 },
  },
  player: {
    startX: -1.4,
    startZ: 21.5,
    maxHp: 120,
    maxShield: 80,
    shieldRegenDelay: 3.6,
    shieldRegenRate: 16,
    shieldRingRegenRate: 25,
    shieldActiveDrainRate: 11,
    shieldActiveDamageMult: 0.35, // Active dome absorbs 65% of incoming damage
    shieldMinActivate: 12,
    radius: 0.58,
    height: 1.85,
    walkSpeed: 7.4,
    carrySpeedMultiplier: 0.72,
    dashSpeed: 19.5,
    dashDuration: 0.22,
    dashCooldown: 1.55,
    fireCooldown: 0.19,
    shotDamage: 20,
    shotSpeed: 64,
    carryDamageCapPerHit: 14, // Prevents one-shot elimination while carrying relay
  },
  relay: {
    maxHp: 150,
    ringRadius: 5.0,
    ringDamageReduction: 0.42, // Softens weak enemy bolts inside the ring (42% reduction)
    chargeRatePerSec: 11.2, // ~9 seconds standing in the ring to reach 100%
    interactRadius: 3.1,
    installBRadius: 3.6,
  },
  enemies: {
    walker: {
      maxHp: 56,
      speed: 4.3,
      radius: 0.62,
      height: 1.5,
      fireRange: 18,
      preferredRange: 10.5,
      fireCooldown: 1.75,
      damage: 11,
      relayDamage: 9,
      projectileSpeed: 24,
    },
    scout: {
      maxHp: 46,
      speed: 4.9,
      hoverHeight: 3.4,
      radius: 0.68,
      fireRange: 26,
      telegraphDuration: 0.72,
      fireCooldown: 2.4,
      damage: 13,
      relayDamage: 10,
      projectileSpeed: 27,
    },
    boss: {
      startX: 0,
      startZ: -45,
      arenaZ: -31,
      maxHp: 420,
      radius: 2.35,
      height: 7.4,
      moveSpeed: 3.5,
      telegraphDuration: 2.25,
      shockwaveRadius: 8.6,
      shockwaveDamage: 34,
      shockwaveRelayDamage: 24,
      vulnerableDuration: 4.9,
      armoredDamageMultiplier: 0.14,
      coreDamageMultiplier: 1.15,
    },
  },
  waves: {
    wave1: [
      { type: 'walker', x: -5.5, z: -2, delay: 0.4 },
      { type: 'walker', x: 5.2, z: -5, delay: 0.8 },
      { type: 'scout', x: 0.5, z: -12, delay: 1.6 },
      { type: 'walker', x: -4.2, z: -14, delay: 5.2 },
      { type: 'walker', x: 4.4, z: -15, delay: 5.8 },
    ] as EnemySpawnSpec[],
    wave2Transit: [
      { type: 'walker', x: -5.2, z: -16, delay: 0.6 },
      { type: 'scout', x: 5.8, z: -18, delay: 1.3 },
      { type: 'walker', x: 3.5, z: -23, delay: 4.2 },
    ] as EnemySpawnSpec[],
    wave2DefendB: [
      { type: 'walker', x: -5.8, z: -27, delay: 0.5 },
      { type: 'walker', x: 5.4, z: -29, delay: 1.0 },
      { type: 'scout', x: -1.2, z: -31, delay: 1.8 },
    ] as EnemySpawnSpec[],
  },
  pickups: {
    playerHealAmount: 35,
    relayRepairAmount: 42,
    pickupRadius: 1.75,
    lifetime: 28,
  },
  camera: {
    fov: 56,
    shoulderOffsetX: 1.05,
    shoulderOffsetY: 2.05,
    followDistance: 5.6,
    minPitch: -0.34,
    maxPitch: 0.64,
    defaultPitch: -0.02,
  },
  quality: {
    high: {
      maxPixelRatio: 1.5,
      shadows: true,
      decorDetail: true,
      maxParticles: 72,
    },
    low: {
      maxPixelRatio: 1,
      shadows: false,
      decorDetail: false,
      maxParticles: 34,
    },
  } as Record<
    QualityLevel,
    { maxPixelRatio: number; shadows: boolean; decorDetail: boolean; maxParticles: number }
  >,
};

// Static physical cover obstacles along the boulevard.
// Right route: armored tracked crawler + concrete cover wall (solid safer path A -> B).
// Left side near A: low red courier pod (physical crouch cover) + open shorter center-left sprint lane.
export const STREET_COLLIDERS: AABB[] = [
  // Right side large sand futuristic tracked crawler (iconic cover silhouette)
  {
    id: 'crawler_right',
    minX: 4.2,
    maxX: 9.8,
    minY: 0,
    maxY: 3.1,
    minZ: 10.6,
    maxZ: 18.4,
    blocksSight: true,
    blocksCamera: true,
  },
  // Left side low red futuristic courier vehicle near A
  {
    id: 'courier_left',
    minX: -9.0,
    maxX: -5.6,
    minY: 0,
    maxY: 1.45,
    minZ: 13.8,
    maxZ: 18.6,
    blocksSight: true,
    blocksCamera: false,
  },
  // Right-flank tactical cover wall + supply crates between A and B (longer protected route)
  {
    id: 'mid_cover_right_1',
    minX: 3.4,
    maxX: 7.4,
    minY: 0,
    maxY: 2.1,
    minZ: 1.0,
    maxZ: 3.1,
    blocksSight: true,
    blocksCamera: true,
  },
  {
    id: 'mid_cover_right_2',
    minX: 4.8,
    maxX: 8.6,
    minY: 0,
    maxY: 2.0,
    minZ: -7.2,
    maxZ: -5.0,
    blocksSight: true,
    blocksCamera: true,
  },
  // Forward left barricade near B for Boss cover
  {
    id: 'forward_cover_left',
    minX: -7.6,
    maxX: -3.6,
    minY: 0,
    maxY: 2.1,
    minZ: -15.5,
    maxZ: -13.3,
    blocksSight: true,
    blocksCamera: true,
  },
  // Forward right low barrier near Boss arena
  {
    id: 'forward_cover_right',
    minX: 4.2,
    maxX: 7.8,
    minY: 0,
    maxY: 1.85,
    minZ: -19.2,
    maxZ: -17.2,
    blocksSight: true,
    blocksCamera: true,
  },
];
