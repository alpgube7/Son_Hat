import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  type AchievementPerks,
  type SavedSessionSnapshot,
  clearSavedSession,
  persistSavedSession,
} from './achievements';
import { SoundEngine } from './audio';
import { MISSION_CONFIG } from './config';
import {
  type WeaponLoadout,
  getBulletEffect,
  getShieldStyle,
  loadSavedLoadout,
  saveLoadout,
} from './customization';
import {
  type ActiveUseAction,
  type AmmoType,
  type ArmorPiece,
  type BackpackGear,
  CONSUMABLE_DEFS,
  type ConsumableKind,
  type GearTier,
  type GroundLootPreview,
  type InventoryItem,
  type InventorySnapshot,
  type SerializedInventoryState,
  type ShieldCoreGear,
  WEAPON_DEFS,
  type WeaponArchetypeId,
  type WeaponInstance,
  computeAmmoCounts,
  computeConsumableCounts,
  computeUsedWeight,
  createAmmoLootItem,
  createArmorLootItem,
  createBackpackGear,
  createBackpackLootItem,
  createConsumableLootItem,
  createHelmetGear,
  createInitialInventoryState,
  createShieldCoreGear,
  createShieldCoreLootItem,
  createVestGear,
  createWeaponLootItem,
  nextLootUid,
} from './inventory';
import { LEVELS, getLevelById } from './levels';
import { buildLevelEnvironment } from './models/biomes';
import {
  type BossRig,
  type EnemyVisual,
  type FieldStationVisual,
  type GroundLootVisual,
  type PlayerRig,
  type RelayVisual,
  createBossGuardianRig,
  createFieldStationVisual,
  createGroundLootVisual,
  createPickupVisual,
  createPlayerRig,
  createRelayVisual,
  createScoutSphereVisual,
  createWalkerEnemyVisual,
} from './models/characters';
import type { EnvironmentBuild } from './models/environment';
import {
  MultiplayerClient,
  type RemoteShotEvent,
  type RemoteSquadPlayer,
  type SquadAssistDamageEvent,
} from './multiplayer';
import {
  DEFAULT_UPGRADES,
  type DifficultyScaling,
  type UpgradeBonuses,
  computeDifficultyScaling,
  computeUpgradeBonuses,
} from './progression';
import { createContactShadowTexture } from './textures';
import type {
  AABB,
  BossState,
  DefeatReason,
  EnemySpawnSpec,
  HudSnapshot,
  LevelConfig,
  MissionPhase,
  QualityLevel,
  RelayPromptAction,
  RelayState,
} from './types';

interface ActiveEnemy {
  id: number;
  type: 'walker' | 'scout';
  x: number;
  y: number;
  z: number;
  hp: number;
  maxHp: number;
  radius: number;
  fireTimer: number;
  telegraphTimer: number;
  flinchTimer: number;
  strafeDir: number;
  avoidDir: number;
  avoidTimer: number;
  stuckTimer: number;
  lastCheckX: number;
  lastCheckZ: number;
  visual: EnemyVisual;
}

interface ActiveFieldStation {
  kind: 'heal' | 'power';
  x: number;
  z: number;
  visual: FieldStationVisual;
}

interface ActiveProjectile {
  fromPlayer: boolean;
  mesh: THREE.Object3D;
  haloMesh?: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  damage: number;
  relayDamage: number;
  life: number;
}

interface ActivePickup {
  kind: 'health' | 'relay_repair';
  mesh: THREE.Group;
  x: number;
  z: number;
  life: number;
}

interface ActiveParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  startScale: number;
}

interface PendingSpawn {
  spec: EnemySpawnSpec;
  timer: number;
}

interface ActiveGroundLoot {
  id: string;
  x: number;
  z: number;
  item: InventoryItem;
  isAirdrop: boolean;
  visual: GroundLootVisual;
  life: number;
}

interface RemoteSquadEntity {
  player: RemoteSquadPlayer;
  rig: PlayerRig;
  x: number;
  z: number;
  yaw: number;
  fireRecoil: number;
}

export type GameAchievementEvent =
  | { type: 'kill'; difficultyMult?: number }
  | { type: 'shield_absorb'; amount: number }
  | { type: 'station_collect' }
  | { type: 'stage_clear'; stage: number; difficultyMult?: number }
  | { type: 'boss_defeat'; difficultyMult?: number }
  | { type: 'level_complete'; levelId: string; flawless: boolean; difficultyMult?: number }
  | { type: 'inventory_changed' };

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onWebGLError: (message: string) => void;
  onGameEvent?: (event: GameAchievementEvent) => void;
  onSavedSessionCleared?: () => void;
  onMultiplayerRoomStart?: (mapId: string, playerCount: number) => void;
}

// Reusable scratch math objects (zero GC allocations in tick loop)
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();
const _camDir = new THREE.Vector3();
const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();

function detectSoftwareWebGL(): { supported: boolean; isSoftwareGl: boolean } {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return { supported: false, isSoftwareGl: true };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoftware = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return { supported: true, isSoftwareGl: isSoftware };
  } catch {
    return { supported: false, isSoftwareGl: true };
  }
}

export class Sector07Engine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private sound = new SoundEngine();

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private hemiLight!: THREE.HemisphereLight;
  private keyLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private envBuild!: EnvironmentBuild;
  private playerRig!: PlayerRig;
  private relayVisual!: RelayVisual;
  private bossRig!: BossRig;
  private shadowTex!: THREE.Texture;
  private maxAniso = 4;

  private isSoftwareGl = false;
  private adaptiveDprScale = 1.0;
  private avgFrameMs = 16.6;
  private slowFrameAccum = 0;
  private disposed = false;
  private frameId = 0;
  private lastTimestamp = 0;
  private elapsedTotal = 0;
  private hudEmitAccum = 0;

  // Shared projectile & particle resources
  private projGeo!: THREE.CylinderGeometry;
  private projHaloGeo!: THREE.TorusGeometry;
  private playerProjMat!: THREE.MeshBasicMaterial;
  private playerProjOuterMat!: THREE.MeshBasicMaterial;
  private enemyProjMat!: THREE.MeshBasicMaterial;
  private sparkGeo!: THREE.OctahedronGeometry;
  private sparkBlueMat!: THREE.MeshBasicMaterial;
  private sparkCoralMat!: THREE.MeshBasicMaterial;
  private sparkGoldMat!: THREE.MeshBasicMaterial;
  private sparkCustomMat!: THREE.MeshBasicMaterial;
  private sparkShieldMat!: THREE.MeshBasicMaterial;

  private trackedDisposables: Array<{ dispose: () => void }> = [];

  // Active Level & Mission state
  private currentLevel: LevelConfig = LEVELS[0];
  private loadout: WeaponLoadout = loadSavedLoadout();
  private perks: AchievementPerks = {
    bonusMaxHp: 0,
    bonusMaxShield: 0,
    damageMult: 1,
    shieldRegenMult: 1,
    dashCooldownMult: 1,
  };
  private upgradeBonuses: UpgradeBonuses = computeUpgradeBonuses(DEFAULT_UPGRADES);
  private difficultyScaling: DifficultyScaling = computeDifficultyScaling(1);

  // PUBG Tactical Inventory, Armor, Weapons & Energy System
  private inventoryOpen = false;
  private playerEnergy = 35; // 0..100 boost gauge
  private helmet: ArmorPiece | null = createHelmetGear(1);
  private vest: ArmorPiece | null = createVestGear(1);
  private backpack: BackpackGear = createBackpackGear(1);
  private shieldCore: ShieldCoreGear = createShieldCoreGear(1);
  private weaponSlots: [WeaponInstance | null, WeaponInstance | null] = [
    { uid: nextLootUid('slot1'), weaponId: 'ar_pulse', ammoInMag: WEAPON_DEFS.ar_pulse.magSize },
    null,
  ];
  private activeWeaponSlot: 0 | 1 = 0;
  private reloadTimer = 0;
  private reloadDuration = 0;
  private bagItems: InventoryItem[] = createInitialInventoryState().bagItems;
  private groundLoot: ActiveGroundLoot[] = [];
  private activeUse: ActiveUseAction | null = null;
  private cloudInventoryBaseline: SerializedInventoryState | null = null;

  // 4-Player Real-Time Multiplayer State
  private multiplayerClient: MultiplayerClient | null = null;
  private remotePlayers = new Map<string, RemoteSquadEntity>();
  private multiplayerActive = false;
  private roomCode = '';
  private localUid = '';
  private localDisplayName = 'Operatif';
  private localLevel = 1;
  private mpStateSendAccum = 0;
  private lastMoveSpeedRatio = 0;

  private tookHealthDamage = false;
  private phase: MissionPhase = 'READY';
  private defeatReason: DefeatReason = 'NONE';
  private paused = false;
  private quality: QualityLevel = 'high';
  private missionTime = 0;
  private currentStage = 1;
  private completedWaves = 0;
  private enemiesDefeated = 0;
  private powerLevel = 1;
  private stageIntermissionTimer = 0;
  private pendingNextStage: number | 'BOSS' | null = null;
  private statusBanner = '';
  private statusBannerTimer = 0;

  // Player state
  private playerX = MISSION_CONFIG.player.startX;
  private playerZ = MISSION_CONFIG.player.startZ;
  private playerVelX = 0;
  private playerVelZ = 0;
  private playerYaw = 0; // 0 looks down -Z
  private playerMoveYaw = 0;
  private playerHp = MISSION_CONFIG.player.maxHp;
  private playerShield = MISSION_CONFIG.player.maxShield;
  private shieldActive = false;
  private shieldRegenDelayTimer = 0;
  private shieldHitFlash = 0;
  private shieldBroken = false;
  private previewShieldTimer = 0;
  private fireCooldown = 0;
  private fireRecoil = 0;
  private dashTimer = 0;
  private dashCooldown = 0;
  private dashDirX = 0;
  private dashDirZ = -1;
  private hitMarkerTimer = 0;
  private hitMarkerCrit = false;
  private damageFlash = 0;
  private cameraRecoil = 0;

  // Camera state
  private camYaw = 0;
  private camPitch = MISSION_CONFIG.camera.defaultPitch;
  private currentCamDist = MISSION_CONFIG.camera.followDistance;

  // Relay state
  private relayState: RelayState = 'DEPLOYED_A';
  private relayX = MISSION_CONFIG.sockets.A.x;
  private relayZ = MISSION_CONFIG.sockets.A.z;
  private lastValidRelayX = MISSION_CONFIG.sockets.A.x;
  private lastValidRelayZ = MISSION_CONFIG.sockets.A.z;
  private relayHp = MISSION_CONFIG.relay.maxHp;
  private relayCharge = 0;
  private wave1ChargeAnnounced = false;

  // Boss state
  private bossState: BossState = 'IDLE_HORIZON';
  private bossX = MISSION_CONFIG.enemies.boss.startX;
  private bossZ = MISSION_CONFIG.enemies.boss.startZ;
  private bossHp = MISSION_CONFIG.enemies.boss.maxHp;
  private bossStateTimer = 0;
  private bossFlinch = 0;
  private bossHazardX = 0;
  private bossHazardZ = -14;
  private bossShockwaveTimer = 0;
  private bossShockwaveDealt = false;

  // Dynamic entities
  private nextEnemyId = 1;
  private enemies: ActiveEnemy[] = [];
  private pendingSpawns: PendingSpawn[] = [];
  private projectiles: ActiveProjectile[] = [];
  private pickups: ActivePickup[] = [];
  private fieldStations: ActiveFieldStation[] = [];
  private particles: ActiveParticle[] = [];
  private pickupDropCounter = 0;

  // Input state
  private keys = new Set<string>();
  private mouseDown = false;
  private pointerLocked = false;
  private dragRotating = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragMoved = false;
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchFiring = false;
  private isTouchDevice = false;

  // Bound DOM listeners for clean teardown
  private onResizeBound: () => void;
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onMouseDownBound: (e: MouseEvent) => void;
  private onMouseUpBound: (e: MouseEvent) => void;
  private onMouseMoveBound: (e: MouseEvent) => void;
  private onWheelBound: (e: WheelEvent) => void;
  private onPointerLockChangeBound: () => void;
  private onContextLostBound: (e: Event) => void;
  private onContextRestoredBound: () => void;
  private onContextMenuBound: (e: MouseEvent) => void;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isTouchDevice =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0);

    this.onResizeBound = this.handleResize.bind(this);
    this.onKeyDownBound = this.handleKeyDown.bind(this);
    this.onKeyUpBound = this.handleKeyUp.bind(this);
    this.onMouseDownBound = this.handleMouseDown.bind(this);
    this.onMouseUpBound = this.handleMouseUp.bind(this);
    this.onMouseMoveBound = this.handleMouseMove.bind(this);
    this.onWheelBound = this.handleWheel.bind(this);
    this.onPointerLockChangeBound = this.handlePointerLockChange.bind(this);
    this.onContextMenuBound = (e: MouseEvent) => {
      e.preventDefault();
    };
    this.onContextLostBound = (e: Event) => {
      e.preventDefault();
      this.setPaused(true);
    };
    this.onContextRestoredBound = () => {
      this.handleResize();
    };

    const probe = detectSoftwareWebGL();
    if (!probe.supported) {
      this.callbacks.onWebGLError(
        'Tarayıcınızda WebGL desteklenmiyor veya devre dışı bırakılmış. Oyunu çalıştırmak için donanım hızlandırmalı WebGL gerekir.',
      );
      return;
    }
    this.isSoftwareGl = probe.isSoftwareGl;

    try {
      this.initThree();
    } catch {
      this.callbacks.onWebGLError(
        '3D grafik bağlamı (WebGL) başlatılamadı. Lütfen tarayıcı donanım hızlandırma ayarlarınızı kontrol edin.',
      );
      return;
    }

    this.attachEvents();
    this.resetMission('READY');
    this.lastTimestamp = performance.now();
    this.scheduleNextFrame();
  }

  private track = <T extends { dispose: () => void }>(item: T): T => {
    this.trackedDisposables.push(item);
    return item;
  };

  private initThree(): void {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setSize(width, height);
    this.applyRendererQuality();

    this.container.innerHTML = '';
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xc8cce0);
    this.scene.fog = new THREE.Fog(0xd4ccdc, 46, 175);

    // Mandatory studio environment reflection on every device
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = envRT.texture;
    this.scene.environmentIntensity = 1.05;
    this.trackedDisposables.push(envRT);
    roomEnv.dispose();
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(
      MISSION_CONFIG.camera.fov,
      width / height,
      0.15,
      340,
    );

    // Biome-driven directional + hemisphere lighting (updated dynamically per level!)
    this.hemiLight = new THREE.HemisphereLight(0x8bb6ea, 0x3b4254, 1.04);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffbe76, 2.25);
    this.keyLight.position.set(30, 22, -26);
    this.keyLight.castShadow = !this.isSoftwareGl && MISSION_CONFIG.quality[this.quality].shadows;
    this.keyLight.shadow.mapSize.set(1536, 1536);
    this.keyLight.shadow.camera.near = 4;
    this.keyLight.shadow.camera.far = 110;
    const d = 28;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.normalBias = 0.025;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.rimLight = new THREE.DirectionalLight(0x7caef0, 0.62);
    this.rimLight.position.set(-22, 16, 22);
    this.scene.add(this.rimLight);

    this.maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.shadowTex = this.track(createContactShadowTexture());

    // Build player rig
    this.playerRig = createPlayerRig(this.shadowTex, this.track);
    this.scene.add(this.playerRig.root);

    // Build tripod energy relay & segmented glowing cyan ground ring
    this.relayVisual = createRelayVisual(this.maxAniso, this.track);
    this.scene.add(this.relayVisual.unitGroup);
    this.scene.add(this.relayVisual.ringGroup);

    // Build Giant Guardian Boss (visible on horizon from frame 1, themed per level!)
    this.bossRig = createBossGuardianRig(this.shadowTex, this.track);
    this.scene.add(this.bossRig.root);
    this.scene.add(this.bossRig.hazardGroup);
    this.scene.add(this.bossRig.shockwaveRing);

    // Build initial Level 1 environment & apply lighting/sky/boss theme
    this.applyLevelEnvironment(this.currentLevel);

    // Shared luminous projectile & spark geometries/materials
    this.projGeo = this.track(new THREE.CylinderGeometry(0.075, 0.075, 1.65, 8));
    this.projGeo.rotateX(Math.PI / 2);
    this.projHaloGeo = this.track(new THREE.TorusGeometry(0.19, 0.028, 6, 14));
    this.playerProjMat = this.track(new THREE.MeshBasicMaterial({ color: 0x9ef8ff }));
    this.playerProjOuterMat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.enemyProjMat = this.track(new THREE.MeshBasicMaterial({ color: 0xff5a3d }));
    this.sparkGeo = this.track(new THREE.OctahedronGeometry(0.14, 0));
    this.sparkBlueMat = this.track(new THREE.MeshBasicMaterial({ color: 0x54ecff }));
    this.sparkCoralMat = this.track(new THREE.MeshBasicMaterial({ color: 0xff6b44 }));
    this.sparkGoldMat = this.track(new THREE.MeshBasicMaterial({ color: 0xffd466 }));
    this.sparkCustomMat = this.track(new THREE.MeshBasicMaterial({ color: 0x54ecff }));
    this.sparkShieldMat = this.track(new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));

    // Apply persisted laser rifle skin, bullet effect, and energy shield color
    this.applyLoadoutVisuals();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private applyLoadoutVisuals(): void {
    const effect = getBulletEffect(this.loadout.effectId);
    const shieldStyle = getShieldStyle(this.loadout.shieldStyleId);

    this.playerRig?.applyWeaponLoadout(this.loadout);
    this.playerProjMat?.color.setHex(effect.beamHex);
    this.playerProjOuterMat?.color.setHex(effect.outerGlowHex);
    this.sparkCustomMat?.color.setHex(effect.sparkHex);
    this.sparkShieldMat?.color.setHex(shieldStyle.domeHex);
  }

  private applyLevelEnvironment(level: LevelConfig): void {
    if (this.envBuild) {
      this.scene.remove(this.envBuild.root);
      this.envBuild.disposables.forEach((d) => d.dispose());
    }

    this.envBuild = buildLevelEnvironment(level, this.maxAniso);
    this.envBuild.farDecorGroup.visible = MISSION_CONFIG.quality[this.quality].decorDetail;
    this.scene.add(this.envBuild.root);

    // Update sky background, distance fog, IBL intensity, and 3-point biome lighting
    this.scene.background = new THREE.Color(level.sky.bgHex);
    this.scene.fog = new THREE.Fog(level.sky.fogHex, level.sky.fogNear, level.sky.fogFar);
    this.scene.environmentIntensity =
      level.biome === 'skybridge' ||
      level.biome === 'arctic' ||
      level.biome === 'desert' ||
      level.biome === 'crystal'
        ? 1.18
        : level.biome === 'harbor' ||
            level.biome === 'metro' ||
            level.biome === 'foundry' ||
            level.biome === 'orbital'
          ? 0.88
          : 1.05;

    this.hemiLight.color.setHex(level.lighting.hemiSky);
    this.hemiLight.groundColor.setHex(level.lighting.hemiGround);
    this.hemiLight.intensity = level.lighting.hemiIntensity;

    this.keyLight.color.setHex(level.lighting.keyColor);
    this.keyLight.intensity = level.lighting.keyIntensity;
    this.keyLight.position.set(...level.lighting.keyOffset);

    this.rimLight.color.setHex(level.lighting.rimColor);
    this.rimLight.intensity = level.lighting.rimIntensity;
    this.rimLight.position.set(...level.lighting.rimPos);

    // Theme the Boss Guardian for this biome
    this.bossRig.applyTheme(level.bossTheme, level.modifiers.bossShockwaveRadiusMult);
  }

  private applyRendererQuality(): void {
    if (!this.renderer) return;
    const preset = MISSION_CONFIG.quality[this.quality];
    const baseRatio = this.isSoftwareGl
      ? 1
      : Math.min(window.devicePixelRatio || 1, preset.maxPixelRatio);
    const ratio = this.isSoftwareGl
      ? 1
      : Math.max(0.75, baseRatio * this.adaptiveDprScale);
    this.renderer.setPixelRatio(ratio);
    const shadowsEnabled = !this.isSoftwareGl && preset.shadows;
    this.renderer.shadowMap.enabled = shadowsEnabled;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    if (this.keyLight) {
      this.keyLight.castShadow = shadowsEnabled;
    }
    if (this.envBuild) {
      this.envBuild.farDecorGroup.visible = preset.decorDetail;
    }
  }

  private attachEvents(): void {
    window.addEventListener('resize', this.onResizeBound);
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('mouseup', this.onMouseUpBound);
    window.addEventListener('mousemove', this.onMouseMoveBound);
    window.addEventListener('wheel', this.onWheelBound, { passive: true });
    document.addEventListener('pointerlockchange', this.onPointerLockChangeBound);

    const dom = this.renderer.domElement;
    dom.addEventListener('mousedown', this.onMouseDownBound);
    dom.addEventListener('contextmenu', this.onContextMenuBound);
    dom.addEventListener('webglcontextlost', this.onContextLostBound);
    dom.addEventListener('webglcontextrestored', this.onContextRestoredBound);
  }

  private handleResize(): void {
    if (!this.renderer || !this.camera || this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.applyRendererQuality();
  }

  private handlePointerLockChange(): void {
    this.pointerLocked = document.pointerLockElement === this.renderer?.domElement;
    this.emitHud();
  }

  private handleWheel(e: WheelEvent): void {
    if (!this.isPlayingPhase() || this.paused || this.inventoryOpen) return;
    if (Math.abs(e.deltaY) < 4) return;
    const nextSlot: 0 | 1 = this.activeWeaponSlot === 0 ? 1 : 0;
    if (this.weaponSlots[nextSlot]) {
      this.switchWeaponSlot(nextSlot);
    }
  }

  private handleKeyDown(e: KeyboardEvent): void {
    // Allow typing in inputs inside lobby / dialogs without hijacking keys
    const targetTag = (e.target as HTMLElement | null)?.tagName;
    if (targetTag === 'INPUT' || targetTag === 'TEXTAREA') return;

    if (e.code === 'Tab' || e.code === 'KeyI') {
      if (this.isPlayingPhase() && !this.paused) {
        e.preventDefault();
        this.toggleInventory();
      }
      return;
    }

    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.inventoryOpen) {
        this.setInventoryOpen(false);
        return;
      }
      if (this.isPlayingPhase()) {
        this.setPaused(!this.paused);
      }
      return;
    }

    if (this.paused || !this.isPlayingPhase()) return;

    this.sound.unlock();
    if (!this.inventoryOpen) {
      this.keys.add(e.code);
    }

    if (e.code === 'KeyF') {
      this.pickupNearestLoot();
      return;
    }
    if (this.inventoryOpen) return;

    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      this.triggerDash();
    } else if (e.code === 'KeyE') {
      this.triggerRelayAction();
    } else if (e.code === 'KeyQ') {
      this.toggleShield();
    } else if (e.code === 'KeyR') {
      this.triggerReload();
    } else if (e.code === 'Digit1') {
      this.switchWeaponSlot(0);
    } else if (e.code === 'Digit2') {
      this.switchWeaponSlot(1);
    } else if (e.code === 'Digit4') {
      this.useQuickConsumable('medkit');
    } else if (e.code === 'Digit5') {
      this.useQuickConsumable('bandage');
    } else if (e.code === 'Digit6') {
      this.useQuickConsumable('energy_drink');
    } else if (e.code === 'Digit7') {
      this.useQuickConsumable('adrenaline');
    } else if (e.code === 'Digit8') {
      this.useQuickConsumable('shield_cell');
    } else if (e.code === 'Digit9') {
      this.useQuickConsumable('relay_kit');
    } else if (e.code === 'Space') {
      e.preventDefault();
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private handleMouseDown(e: MouseEvent): void {
    if (!this.isPlayingPhase() || this.paused || this.inventoryOpen) return;
    if (e.button === 2) {
      e.preventDefault();
      this.sound.unlock();
      this.toggleShield();
      return;
    }
    if (e.button !== 0) return;
    this.sound.unlock();
    this.mouseDown = true;

    if (!this.pointerLocked) {
      try {
        const res = this.renderer.domElement.requestPointerLock?.() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      } catch {
        // Fallback drag mode stays active
      }
      this.dragRotating = true;
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
      this.dragMoved = false;
    }
  }

  private handleMouseUp(e: MouseEvent): void {
    if (e.button === 0) {
      this.mouseDown = false;
      this.dragRotating = false;
    }
  }

  private handleMouseMove(e: MouseEvent): void {
    if (!this.isPlayingPhase() || this.paused || this.inventoryOpen) return;

    if (this.pointerLocked) {
      this.applyLookDelta(e.movementX, e.movementY, 0.0024);
    } else if (this.dragRotating) {
      const dx = e.clientX - this.dragStartX;
      const dy = e.clientY - this.dragStartY;
      if (Math.abs(dx) + Math.abs(dy) > 3) {
        this.dragMoved = true;
      }
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
      this.applyLookDelta(dx, dy, 0.0046);
    }
  }

  private applyLookDelta(dx: number, dy: number, sensitivity: number): void {
    this.camYaw -= dx * sensitivity;
    this.camPitch = THREE.MathUtils.clamp(
      this.camPitch - dy * sensitivity,
      MISSION_CONFIG.camera.minPitch,
      MISSION_CONFIG.camera.maxPitch,
    );
  }

  // ---- Public API for React UI & Touch Controls ----

  private getPlayerMaxHp(): number {
    return MISSION_CONFIG.player.maxHp + this.perks.bonusMaxHp + this.upgradeBonuses.bonusMaxHp;
  }

  private getPlayerMaxShield(): number {
    return (
      MISSION_CONFIG.player.maxShield +
      this.perks.bonusMaxShield +
      this.upgradeBonuses.bonusMaxShield +
      this.shieldCore.bonusMaxShield
    );
  }

  private getMaxBagWeight(): number {
    return this.backpack.maxWeight + this.upgradeBonuses.bonusPackWeight;
  }

  private getActiveWeapon(): WeaponInstance {
    const active = this.weaponSlots[this.activeWeaponSlot];
    if (active) return active;
    const other = this.weaponSlots[this.activeWeaponSlot === 0 ? 1 : 0];
    if (other) {
      this.activeWeaponSlot = this.activeWeaponSlot === 0 ? 1 : 0;
      return other;
    }
    const fallback: WeaponInstance = {
      uid: nextLootUid('slot1'),
      weaponId: 'ar_pulse',
      ammoInMag: WEAPON_DEFS.ar_pulse.magSize,
    };
    this.weaponSlots[0] = fallback;
    this.activeWeaponSlot = 0;
    return fallback;
  }

  private syncActiveWeaponVisual(): void {
    const active = this.getActiveWeapon();
    this.playerRig?.setWeaponArchetype(active.weaponId);
  }

  public setAchievementPerks(nextPerks: AchievementPerks): void {
    const prevMaxHp = this.getPlayerMaxHp();
    const prevMaxShield = this.getPlayerMaxShield();
    this.perks = { ...nextPerks };
    this.reconcileMaxVitals(prevMaxHp, prevMaxShield);
    this.emitHud();
  }

  public setUpgradeBonuses(bonuses: UpgradeBonuses): void {
    const prevMaxHp = this.getPlayerMaxHp();
    const prevMaxShield = this.getPlayerMaxShield();
    this.upgradeBonuses = { ...bonuses };
    this.reconcileMaxVitals(prevMaxHp, prevMaxShield);
    this.emitHud();
  }

  public setSquadDifficulty(playerCount: number): void {
    this.difficultyScaling = computeDifficultyScaling(playerCount);
    this.emitHud();
  }

  public applyCloudInventory(inv: SerializedInventoryState): void {
    const clone = JSON.parse(JSON.stringify(inv)) as SerializedInventoryState;
    this.cloudInventoryBaseline = clone;
    this.restoreInventoryState(clone);
    this.emitHud();
  }

  public exportInventoryState(): SerializedInventoryState {
    return {
      weapons: [
        this.weaponSlots[0] ? { ...this.weaponSlots[0] } : null,
        this.weaponSlots[1] ? { ...this.weaponSlots[1] } : null,
      ],
      activeWeaponSlot: this.activeWeaponSlot,
      helmet: this.helmet ? { ...this.helmet } : null,
      vest: this.vest ? { ...this.vest } : null,
      backpack: { ...this.backpack },
      shieldCore: { ...this.shieldCore },
      bagItems: this.bagItems.map((it) => ({ ...it })),
    };
  }

  private restoreInventoryState(inv: SerializedInventoryState): void {
    const prevMaxShield = this.getPlayerMaxShield();
    this.weaponSlots = [
      inv.weapons[0] ? { ...inv.weapons[0] } : null,
      inv.weapons[1] ? { ...inv.weapons[1] } : null,
    ];
    if (!this.weaponSlots[0] && !this.weaponSlots[1]) {
      this.weaponSlots[0] = {
        uid: nextLootUid('slot1'),
        weaponId: 'ar_pulse',
        ammoInMag: WEAPON_DEFS.ar_pulse.magSize,
      };
    }
    this.activeWeaponSlot = this.weaponSlots[inv.activeWeaponSlot] ? inv.activeWeaponSlot : 0;
    this.helmet = inv.helmet ? { ...inv.helmet } : null;
    this.vest = inv.vest ? { ...inv.vest } : null;
    this.backpack = inv.backpack ? { ...inv.backpack } : createBackpackGear(1);
    this.shieldCore = inv.shieldCore ? { ...inv.shieldCore } : createShieldCoreGear(1);
    this.bagItems = Array.isArray(inv.bagItems) ? inv.bagItems.map((it) => ({ ...it })) : [];
    this.reloadTimer = 0;
    this.reloadDuration = 0;
    this.activeUse = null;
    this.syncActiveWeaponVisual();
    this.reconcileMaxVitals(this.getPlayerMaxHp(), prevMaxShield);
  }

  private reconcileMaxVitals(prevMaxHp: number, prevMaxShield: number): void {
    const newMaxHp = this.getPlayerMaxHp();
    const newMaxShield = this.getPlayerMaxShield();
    if (this.phase === 'READY') {
      this.playerHp = newMaxHp;
      this.playerShield = newMaxShield;
    } else {
      const hpDelta = newMaxHp - prevMaxHp;
      this.playerHp =
        hpDelta > 0 ? Math.min(newMaxHp, this.playerHp + hpDelta) : Math.min(newMaxHp, this.playerHp);
      const shieldDelta = newMaxShield - prevMaxShield;
      this.playerShield =
        shieldDelta > 0
          ? Math.min(newMaxShield, this.playerShield + shieldDelta)
          : Math.min(newMaxShield, this.playerShield);
    }
  }

  public startGame(): void {
    this.sound.unlock();
    clearSavedSession();
    this.callbacks.onSavedSessionCleared?.();
    this.resetMission('WAVE1_DEFEND_A');
    this.setBanner(
      `${this.currentLevel.name}: A halkasında kalıp röleyi şarj et, makineleri püskürt.`,
      4.5,
    );
    this.emitHud();
  }

  public restartGame(): void {
    this.sound.unlock();
    clearSavedSession();
    this.callbacks.onSavedSessionCleared?.();
    this.resetMission('WAVE1_DEFEND_A');
    this.setBanner(`${this.currentLevel.name} sıfırlandı. A yuvasını savun ve şarjı doldur.`, 3.8);
    this.emitHud();
  }

  public selectLevel(levelId: string, autoStart = false): void {
    const next = getLevelById(levelId);
    const changed = next.id !== this.currentLevel.id;
    this.currentLevel = next;
    if (changed) {
      this.applyLevelEnvironment(next);
    }
    if (autoStart) {
      this.sound.unlock();
      clearSavedSession();
      this.callbacks.onSavedSessionCleared?.();
      this.resetMission('WAVE1_DEFEND_A');
      this.setBanner(
        `Bölüm ${next.index} · ${next.name}: A halkasında röleyi şarj et ve hattı koru.`,
        4.5,
      );
    } else {
      this.resetMission('READY');
    }
    this.emitHud();
  }

  public exportSavedSession(): SavedSessionSnapshot | null {
    if (!this.isPlayingPhase()) return null;
    return {
      version: 1,
      savedAt: Date.now(),
      levelId: this.currentLevel.id,
      levelIndex: this.currentLevel.index,
      levelName: this.currentLevel.name,
      phase: this.phase,
      currentStage: this.currentStage,
      completedWaves: this.completedWaves,
      enemiesDefeated: this.enemiesDefeated,
      powerLevel: this.powerLevel,
      missionTime: this.missionTime,
      tookHealthDamage: this.tookHealthDamage,
      playerX: this.playerX,
      playerZ: this.playerZ,
      camYaw: this.camYaw,
      camPitch: this.camPitch,
      playerHp: this.playerHp,
      playerEnergy: Math.round(this.playerEnergy),
      playerShield: this.playerShield,
      shieldActive: this.shieldActive,
      shieldBroken: this.shieldBroken,
      inventory: this.exportInventoryState(),
      relayState: this.relayState,
      relayX: this.relayX,
      relayZ: this.relayZ,
      relayHp: this.relayHp,
      relayCharge: this.relayCharge,
      wave1ChargeAnnounced: this.wave1ChargeAnnounced,
      bossState: this.bossState,
      bossX: this.bossX,
      bossZ: this.bossZ,
      bossHp: this.bossHp,
      stageIntermissionTimer: this.stageIntermissionTimer,
      pendingNextStage: this.pendingNextStage,
      activeEnemies: this.enemies.map((e) => ({
        type: e.type,
        x: e.x,
        z: e.z,
        hp: e.hp,
        maxHp: e.maxHp,
      })),
      pendingSpawns: this.pendingSpawns.map((p) => ({
        spec: { ...p.spec },
        timer: p.timer,
      })),
      activeStations: this.fieldStations.map((st) => ({
        kind: st.kind,
        x: st.x,
        z: st.z,
      })),
    };
  }

  public returnToMainMenu(saveProgress: boolean): SavedSessionSnapshot | null {
    let saved: SavedSessionSnapshot | null = null;
    if (saveProgress && this.isPlayingPhase()) {
      saved = this.exportSavedSession();
      if (saved) {
        persistSavedSession(saved);
      }
    } else if (!saveProgress) {
      clearSavedSession();
    }

    if (document.pointerLockElement === this.renderer?.domElement) {
      try {
        document.exitPointerLock?.();
      } catch {
        // ignore
      }
    }

    this.sound.stopAllLoops();
    this.resetMission('READY');
    return saved;
  }

  public resumeSavedSession(session: SavedSessionSnapshot): void {
    this.sound.unlock();
    const next = getLevelById(session.levelId);
    const changed = next.id !== this.currentLevel.id;
    this.currentLevel = next;
    if (changed) {
      this.applyLevelEnvironment(next);
    }

    this.clearAllInputs();
    this.clearDynamicEntities();

    this.phase = session.phase;
    this.defeatReason = 'NONE';
    this.paused = false;
    this.currentStage = session.currentStage;
    this.completedWaves = session.completedWaves;
    this.enemiesDefeated = session.enemiesDefeated;
    this.powerLevel = Math.max(1, session.powerLevel || 1);
    this.missionTime = Math.max(0, session.missionTime || 0);
    this.tookHealthDamage = Boolean(session.tookHealthDamage);
    this.stageIntermissionTimer = Math.max(0, session.stageIntermissionTimer || 0);
    this.pendingNextStage = session.pendingNextStage ?? null;

    this.playerX = session.playerX;
    this.playerZ = session.playerZ;
    this.playerVelX = 0;
    this.playerVelZ = 0;
    this.camYaw = session.camYaw;
    this.camPitch = THREE.MathUtils.clamp(
      session.camPitch,
      MISSION_CONFIG.camera.minPitch,
      MISSION_CONFIG.camera.maxPitch,
    );
    this.playerYaw = this.camYaw;
    this.playerMoveYaw = this.camYaw;
    this.playerHp = THREE.MathUtils.clamp(session.playerHp, 1, this.getPlayerMaxHp());
    this.playerEnergy = THREE.MathUtils.clamp(session.playerEnergy ?? 35, 0, 100);
    this.playerShield = THREE.MathUtils.clamp(session.playerShield, 0, this.getPlayerMaxShield());
    this.shieldActive = Boolean(session.shieldActive) && this.playerShield > 0 && session.relayState !== 'CARRIED';
    this.shieldBroken = Boolean(session.shieldBroken);
    if (session.inventory) {
      this.restoreInventoryState(session.inventory);
    } else if (this.cloudInventoryBaseline) {
      this.restoreInventoryState(this.cloudInventoryBaseline);
    }
    this.inventoryOpen = false;
    this.spawnInitialMapLoot();
    this.shieldRegenDelayTimer = 0;
    this.shieldHitFlash = 0;
    this.fireCooldown = 0;
    this.fireRecoil = 0;
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.hitMarkerTimer = 0;
    this.damageFlash = 0;
    this.cameraRecoil = 0;

    // Restore Relay state & attachment
    this.relayState = session.relayState;
    this.relayX = session.relayX;
    this.relayZ = session.relayZ;
    this.lastValidRelayX = this.relayX;
    this.lastValidRelayZ = this.relayZ;
    this.relayHp = THREE.MathUtils.clamp(session.relayHp, 1, MISSION_CONFIG.relay.maxHp);
    this.relayCharge = THREE.MathUtils.clamp(session.relayCharge, 0, 100);
    this.wave1ChargeAnnounced = Boolean(session.wave1ChargeAnnounced);
    if (this.relayState === 'CARRIED') {
      this.attachRelayToPlayer();
    } else {
      this.detachRelayToGround(this.relayX, this.relayZ);
    }

    // Restore Boss state cleanly
    this.bossX = session.bossX;
    this.bossZ = session.bossZ;
    const bossMaxHp = Math.round(
      MISSION_CONFIG.enemies.boss.maxHp * this.currentLevel.modifiers.bossHpMult,
    );
    this.bossHp = THREE.MathUtils.clamp(session.bossHp, 1, bossMaxHp);
    this.bossState = session.bossState;
    this.bossFlinch = 0;
    this.bossShockwaveTimer = 0;
    this.bossShockwaveDealt = false;
    this.bossRig.root.visible = this.bossState !== 'DEFEATED';
    this.bossRig.root.position.set(this.bossX, 0, this.bossZ);
    this.bossRig.hazardGroup.visible = false;
    this.bossRig.shockwaveRing.visible = false;
    if (this.phase === 'BOSS' && (this.bossState === 'TELEGRAPH' || this.bossState === 'SHOCKWAVE')) {
      this.bossState = 'ADVANCING';
    } else if (this.phase === 'BOSS' && this.bossState === 'VULNERABLE') {
      this.bossStateTimer = MISSION_CONFIG.enemies.boss.vulnerableDuration * 0.7;
    }

    // Restore surviving enemies
    for (const savedEnemy of session.activeEnemies || []) {
      const isScout = savedEnemy.type === 'scout';
      const cfg = isScout ? MISSION_CONFIG.enemies.scout : MISSION_CONFIG.enemies.walker;
      const visual = isScout
        ? createScoutSphereVisual(this.shadowTex, this.track)
        : createWalkerEnemyVisual(this.shadowTex, this.track);
      visual.root.position.set(savedEnemy.x, 0, savedEnemy.z);
      this.scene.add(visual.root);
      this.enemies.push({
        id: this.nextEnemyId++,
        type: savedEnemy.type,
        x: savedEnemy.x,
        y: isScout ? MISSION_CONFIG.enemies.scout.hoverHeight : 0,
        z: savedEnemy.z,
        hp: Math.max(1, savedEnemy.hp),
        maxHp: Math.max(1, savedEnemy.maxHp),
        radius: cfg.radius,
        fireTimer: 0.9 + Math.random() * 0.8,
        telegraphTimer: 0,
        flinchTimer: 0,
        strafeDir: Math.random() > 0.5 ? 1 : -1,
        avoidDir: savedEnemy.x >= 0 ? -1 : 1,
        avoidTimer: 0,
        stuckTimer: 0,
        lastCheckX: savedEnemy.x,
        lastCheckZ: savedEnemy.z,
        visual,
      });
    }

    // Restore pending wave spawns
    this.pendingSpawns = (session.pendingSpawns || []).map((p) => ({
      spec: { ...p.spec },
      timer: Math.max(0.1, p.timer),
    }));

    // Restore active Healing / Power field stations
    for (const savedSt of session.activeStations || []) {
      const visual = createFieldStationVisual(savedSt.kind, this.track);
      visual.group.position.set(savedSt.x, 0, savedSt.z);
      this.scene.add(visual.group);
      this.fieldStations.push({
        kind: savedSt.kind,
        x: savedSt.x,
        z: savedSt.z,
        visual,
      });
    }

    this.syncPlayerAndCamera(0.016, true);
    this.setBanner(
      `Kayıtlı görevden devam ediliyor · Bölüm ${this.currentLevel.index} (${this.currentLevel.name})`,
      3.6,
    );
    this.emitHud();
  }

  public setPaused(paused: boolean): void {
    if (!this.isPlayingPhase() && paused) return;
    this.paused = paused;
    if (paused) {
      this.sound.stopAllLoops();
      this.clearAllInputs();
      if (document.pointerLockElement === this.renderer?.domElement) {
        try {
          document.exitPointerLock?.();
        } catch {
          // ignore
        }
      }
    }
    this.emitHud();
  }

  public setQuality(q: QualityLevel): void {
    this.quality = q;
    this.adaptiveDprScale = 1.0;
    this.slowFrameAccum = 0;
    this.applyRendererQuality();
    this.emitHud();
  }

  public toggleMute(): void {
    this.sound.setMuted(!this.sound.isMuted());
    this.emitHud();
  }

  public playAchievementSound(): void {
    this.sound.playAchievementUnlock();
  }

  public clearAllInputs(): void {
    this.keys.clear();
    this.mouseDown = false;
    this.dragRotating = false;
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.touchFiring = false;
  }

  public enableTouchMode(): void {
    if (!this.isTouchDevice) {
      this.isTouchDevice = true;
      this.emitHud();
    }
  }

  public setTouchMove(x: number, y: number): void {
    this.isTouchDevice = true;
    this.touchMoveX = THREE.MathUtils.clamp(x, -1, 1);
    this.touchMoveY = THREE.MathUtils.clamp(y, -1, 1);
  }

  public addTouchLook(dx: number, dy: number): void {
    this.isTouchDevice = true;
    if (!this.isPlayingPhase() || this.paused) return;
    this.applyLookDelta(dx, dy, 0.0052);
  }

  public setTouchFire(active: boolean): void {
    this.isTouchDevice = true;
    this.sound.unlock();
    this.touchFiring = active;
  }

  public setWeaponLoadout(partial: Partial<WeaponLoadout>): void {
    const shieldChanged =
      partial.shieldStyleId !== undefined && partial.shieldStyleId !== this.loadout.shieldStyleId;
    this.loadout = { ...this.loadout, ...partial };
    saveLoadout(this.loadout);
    this.applyLoadoutVisuals();
    if (shieldChanged) {
      this.previewShieldTimer = 1.9;
    }
    this.emitHud();
  }

  public toggleShield(): void {
    if (!this.isPlayingPhase() || this.paused) return;
    if (this.relayState === 'CARRIED') {
      this.setBanner('Röle taşırken aktif kalkan bariyeri açılamaz.', 2.0);
      this.emitHud();
      return;
    }

    if (this.shieldActive) {
      this.shieldActive = false;
      this.sound.playShieldToggle(false);
      this.emitHud();
      return;
    }

    if (this.shieldBroken || this.playerShield < MISSION_CONFIG.player.shieldMinActivate) {
      this.setBanner('Enerji kalkanı doluyor — biraz bekle.', 1.8);
      this.emitHud();
      return;
    }

    this.shieldActive = true;
    this.sound.playShieldToggle(true);
    this.emitHud();
  }

  public triggerDash(): void {
    if (!this.isPlayingPhase() || this.paused) return;
    if (this.relayState === 'CARRIED') return; // Disabled while carrying relay
    if (this.dashCooldown > 0 || this.dashTimer > 0) return;

    const move = this.getDesiredMoveWorld();
    if (move.len > 0.1) {
      this.dashDirX = move.x / move.len;
      this.dashDirZ = move.z / move.len;
    } else {
      // Dash forward along camera yaw if stationary
      this.dashDirX = -Math.sin(this.camYaw);
      this.dashDirZ = -Math.cos(this.camYaw);
    }

    this.dashTimer = MISSION_CONFIG.player.dashDuration;
    this.dashCooldown =
      MISSION_CONFIG.player.dashCooldown *
      this.currentLevel.modifiers.dashCooldownMult *
      this.perks.dashCooldownMult *
      this.upgradeBonuses.dashCooldownMult;
    this.sound.playDash();
  }

  public triggerRelayAction(): void {
    if (!this.isPlayingPhase() || this.paused) return;

    const distToRelay = Math.hypot(this.playerX - this.relayX, this.playerZ - this.relayZ);
    const distToB = Math.hypot(
      this.playerX - this.currentLevel.sockets.B.x,
      this.playerZ - this.currentLevel.sockets.B.z,
    );

    if (this.relayState === 'CARRIED') {
      // Only allow installing into Socket B when close to B AND during TRANSPORT_TO_B!
      if (this.phase === 'TRANSPORT_TO_B' && distToB <= MISSION_CONFIG.relay.installBRadius) {
        this.installRelayAtB();
      } else {
        // Safely drop relay on open street so player can fight back; never locks mission or installs in wrong spot
        this.dropRelaySafely();
        if (this.phase === 'TRANSPORT_TO_B') {
          this.setBanner('Röle bırakıldı — savunmaya geç veya B yuvasına yaklaşıp kur.', 2.8);
        }
      }
      this.emitHud();
      return;
    }

    // Attempting to pick up relay
    if (distToRelay <= MISSION_CONFIG.relay.interactRadius) {
      if (this.phase === 'WAVE1_DEFEND_A') {
        this.setBanner(
          this.relayCharge < 100
            ? 'Önce A halkasında kalarak röle şarjını %100 yap.'
            : 'Kısım 1 makinelerini temizle; ardından röleyi taşıyabilirsin.',
          2.6,
        );
        this.emitHud();
        return;
      }

      if (this.phase === 'TRANSPORT_TO_B') {
        this.relayState = 'CARRIED';
        this.attachRelayToPlayer();
        this.sound.playRelayAction('pickup');
        this.setBanner('Röle taşınıyor — ateş ve sıyrılma kapalı. B yuvasına ilerle.', 3.2);
        this.emitHud();
      } else if (this.relayState === 'DEPLOYED_B') {
        this.setBanner('Röle B yuvasına sabitlendi — hattı koru.', 2.2);
        this.emitHud();
      }
    }
  }

  public getSnapshot(): HudSnapshot {
    return this.buildHudSnapshot();
  }

  // ---- PUBG Inventory, Gear, Consumables, Reload & Loot API ----

  public toggleInventory(): void {
    this.setInventoryOpen(!this.inventoryOpen);
  }

  public setInventoryOpen(open: boolean): void {
    if (!this.isPlayingPhase() && open) return;
    this.inventoryOpen = open;
    if (open) {
      this.clearAllInputs();
      if (document.pointerLockElement === this.renderer?.domElement) {
        try {
          document.exitPointerLock?.();
        } catch {
          // ignore
        }
      }
    }
    this.emitHud();
  }

  public switchWeaponSlot(slot: 0 | 1): void {
    if (!this.isPlayingPhase() || this.paused) return;
    if (!this.weaponSlots[slot] || this.activeWeaponSlot === slot) return;
    this.activeWeaponSlot = slot;
    this.reloadTimer = 0;
    this.reloadDuration = 0;
    this.activeUse = null;
    this.syncActiveWeaponVisual();
    this.sound.playWeaponSwitch();
    const w = this.weaponSlots[slot];
    if (w) {
      this.setBanner(`Aktif Silah: ${WEAPON_DEFS[w.weaponId].name}`, 1.8);
    }
    this.callbacks.onGameEvent?.({ type: 'inventory_changed' });
    this.emitHud();
  }

  public triggerReload(): void {
    if (!this.isPlayingPhase() || this.paused || this.reloadTimer > 0) return;
    const active = this.getActiveWeapon();
    const def = WEAPON_DEFS[active.weaponId];
    if (active.ammoInMag >= def.magSize) return;
    const reserve = this.getAmmoCount(def.ammoType);
    if (reserve <= 0) {
      this.setBanner(`${def.shortName} için cephane tükendi — yerden mermi topla!`, 2.0);
      this.emitHud();
      return;
    }
    this.activeUse = null;
    this.reloadDuration = def.reloadTime;
    this.reloadTimer = def.reloadTime;
    this.sound.playReload();
    this.emitHud();
  }

  private getAmmoCount(ammoType: AmmoType): number {
    let total = 0;
    for (const item of this.bagItems) {
      if (item.category === 'ammo' && item.ammoType === ammoType) {
        total += item.quantity;
      }
    }
    return total;
  }

  private consumeAmmo(ammoType: AmmoType, needed: number): number {
    let taken = 0;
    for (let i = this.bagItems.length - 1; i >= 0 && taken < needed; i--) {
      const item = this.bagItems[i];
      if (item.category !== 'ammo' || item.ammoType !== ammoType) continue;
      const take = Math.min(item.quantity, needed - taken);
      item.quantity -= take;
      taken += take;
      if (item.quantity <= 0) {
        this.bagItems.splice(i, 1);
      }
    }
    return taken;
  }

  private addItemToBag(item: InventoryItem): boolean {
    const used = computeUsedWeight(this.bagItems);
    const maxW = this.getMaxBagWeight();
    const addWeight = item.unitWeight * item.quantity;

    // Stackable ammo or consumable
    if (item.category === 'ammo' && item.ammoType) {
      const maxFitQty = item.unitWeight > 0 ? Math.floor((maxW - used) / item.unitWeight) : item.quantity;
      const takeQty = Math.min(item.quantity, Math.max(0, maxFitQty));
      if (takeQty <= 0) return false;
      const existing = this.bagItems.find((b) => b.category === 'ammo' && b.ammoType === item.ammoType);
      if (existing) {
        existing.quantity += takeQty;
      } else {
        this.bagItems.push({ ...item, quantity: takeQty });
      }
      return true;
    }

    if (item.category === 'consumable' && item.consumableKind) {
      if (used + addWeight > maxW + 0.01) return false;
      const existing = this.bagItems.find(
        (b) => b.category === 'consumable' && b.consumableKind === item.consumableKind,
      );
      if (existing) {
        existing.quantity += item.quantity;
      } else {
        this.bagItems.push({ ...item });
      }
      return true;
    }

    if (used + addWeight > maxW + 0.01 || this.bagItems.length >= 34) {
      return false;
    }
    this.bagItems.push({ ...item });
    return true;
  }

  private spawnGroundLootItem(x: number, z: number, item: InventoryItem, isAirdrop = false): void {
    const pos = this.findClearSpawnPoint(x, z, isAirdrop ? 1.1 : 0.72);
    const visual = createGroundLootVisual(item.category, item.tier, isAirdrop);
    visual.group.position.set(pos.x, 0, pos.z);
    this.scene.add(visual.group);
    this.groundLoot.push({
      id: nextLootUid('gl'),
      x: pos.x,
      z: pos.z,
      item,
      isAirdrop,
      visual,
      life: isAirdrop ? 240 : 180,
    });
  }

  public pickupNearestLoot(): void {
    if (!this.isPlayingPhase() || this.paused) return;
    let bestIdx = -1;
    let bestDist = 3.2;
    for (let i = 0; i < this.groundLoot.length; i++) {
      const gl = this.groundLoot[i];
      const d = Math.hypot(this.playerX - gl.x, this.playerZ - gl.z);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    if (bestIdx === -1) return;
    this.pickupLootById(this.groundLoot[bestIdx].id);
  }

  public pickupLootById(lootId: string): void {
    const idx = this.groundLoot.findIndex((g) => g.id === lootId);
    if (idx === -1) return;
    const gl = this.groundLoot[idx];
    const dist = Math.hypot(this.playerX - gl.x, this.playerZ - gl.z);
    if (dist > 4.2) return;

    const item = gl.item;
    let consumed = false;

    // Smart PUBG auto-equip for higher-tier gear or empty weapon slot
    if (item.category === 'weapon' && item.weaponId) {
      const emptySlot: 0 | 1 | -1 = !this.weaponSlots[0] ? 0 : !this.weaponSlots[1] ? 1 : -1;
      if (emptySlot !== -1) {
        const def = WEAPON_DEFS[item.weaponId];
        this.weaponSlots[emptySlot] = {
          uid: nextLootUid('wpn'),
          weaponId: item.weaponId,
          ammoInMag: item.ammoInMag ?? def.magSize,
        };
        this.activeWeaponSlot = emptySlot;
        this.syncActiveWeaponVisual();
        this.setBanner(`Silah Kuşanıldı: ${def.name} (Slot ${emptySlot + 1})`, 2.2);
        consumed = true;
      } else {
        // Swap with active slot and drop old weapon on ground
        const prev = this.weaponSlots[this.activeWeaponSlot];
        const def = WEAPON_DEFS[item.weaponId];
        this.weaponSlots[this.activeWeaponSlot] = {
          uid: nextLootUid('wpn'),
          weaponId: item.weaponId,
          ammoInMag: item.ammoInMag ?? def.magSize,
        };
        this.reloadTimer = 0;
        this.syncActiveWeaponVisual();
        if (prev) {
          this.spawnGroundLootItem(
            this.playerX + 0.7,
            this.playerZ + 0.4,
            createWeaponLootItem(prev.weaponId, prev.ammoInMag),
          );
        }
        this.setBanner(`Silah Değiştirildi: ${def.name}`, 2.2);
        consumed = true;
      }
    } else if (item.category === 'helmet') {
      const nextHelmet = createHelmetGear(item.tier);
      if (item.durability !== undefined) nextHelmet.durability = item.durability;
      if (!this.helmet || nextHelmet.tier > this.helmet.tier || (nextHelmet.tier === this.helmet.tier && nextHelmet.durability > this.helmet.durability)) {
        const old = this.helmet;
        this.helmet = nextHelmet;
        if (old && old.durability > 0) {
          this.spawnGroundLootItem(this.playerX - 0.6, this.playerZ + 0.4, createArmorLootItem('helmet', old.tier, old.durability));
        }
        this.setBanner(`Kuşanıldı: ${nextHelmet.name}`, 2.0);
        consumed = true;
      } else {
        consumed = this.addItemToBag(item);
      }
    } else if (item.category === 'vest') {
      const nextVest = createVestGear(item.tier);
      if (item.durability !== undefined) nextVest.durability = item.durability;
      if (!this.vest || nextVest.tier > this.vest.tier || (nextVest.tier === this.vest.tier && nextVest.durability > this.vest.durability)) {
        const old = this.vest;
        this.vest = nextVest;
        if (old && old.durability > 0) {
          this.spawnGroundLootItem(this.playerX + 0.6, this.playerZ - 0.4, createArmorLootItem('vest', old.tier, old.durability));
        }
        this.setBanner(`Kuşanıldı: ${nextVest.name}`, 2.0);
        consumed = true;
      } else {
        consumed = this.addItemToBag(item);
      }
    } else if (item.category === 'backpack') {
      const nextBag = createBackpackGear(item.tier);
      if (nextBag.tier > this.backpack.tier) {
        this.backpack = nextBag;
        this.setBanner(`Kuşanıldı: ${nextBag.name} (Kapasite +${nextBag.maxWeight})`, 2.2);
        consumed = true;
      } else {
        this.setBanner('Mevcut sırt çantan aynı veya daha üst seviye.', 1.8);
        this.emitHud();
        return;
      }
    } else if (item.category === 'shield_core') {
      const prevMaxShield = this.getPlayerMaxShield();
      const nextCore = createShieldCoreGear(item.tier);
      if (nextCore.tier > this.shieldCore.tier) {
        this.shieldCore = nextCore;
        this.reconcileMaxVitals(this.getPlayerMaxHp(), prevMaxShield);
        this.playerShield = this.getPlayerMaxShield();
        this.shieldBroken = false;
        this.setBanner(`Kuşanıldı: ${nextCore.name} (+${nextCore.bonusMaxShield} Kalkan)`, 2.2);
        consumed = true;
      } else {
        consumed = this.addItemToBag(item);
      }
    } else {
      consumed = this.addItemToBag(item);
      if (consumed) {
        this.setBanner(`Alındı: ${item.name}${item.quantity > 1 ? ` x${item.quantity}` : ''}`, 1.8);
      }
    }

    if (!consumed) {
      this.setBanner('Sırt çantası dolu! Daha büyük çanta bul veya eşya bırak.', 2.2);
      this.emitHud();
      return;
    }

    this.sound.playLootPickup(item.tier >= 3 || gl.isAirdrop);
    this.scene.remove(gl.visual.group);
    gl.visual.dispose();
    this.groundLoot.splice(idx, 1);
    this.callbacks.onGameEvent?.({ type: 'inventory_changed' });
    this.emitHud();
  }

  public useQuickConsumable(kind: ConsumableKind): void {
    if (!this.isPlayingPhase() || this.paused) return;
    const item = this.bagItems.find((b) => b.category === 'consumable' && b.consumableKind === kind && b.quantity > 0);
    if (!item) {
      this.setBanner(`Çantada ${CONSUMABLE_DEFS[kind].name} yok.`, 1.6);
      this.emitHud();
      return;
    }
    this.useInventoryItem(item.id);
  }

  public useInventoryItem(itemId: string): void {
    if (!this.isPlayingPhase() || this.paused) return;
    const item = this.bagItems.find((b) => b.id === itemId);
    if (!item || item.category !== 'consumable' || !item.consumableKind || item.quantity <= 0) return;
    if (this.activeUse) return;

    const def = CONSUMABLE_DEFS[item.consumableKind];
    if (def.healAmount > 0 && def.energyAmount === 0 && this.playerHp >= this.getPlayerMaxHp()) {
      this.setBanner('Görevli canı zaten tam.', 1.5);
      this.emitHud();
      return;
    }
    if (def.shieldAmount > 0 && this.playerShield >= this.getPlayerMaxShield()) {
      this.setBanner('Enerji kalkanı zaten tam.', 1.5);
      this.emitHud();
      return;
    }
    if (def.relayRepairAmount > 0 && this.relayHp >= MISSION_CONFIG.relay.maxHp) {
      this.setBanner('Röle bütünlüğü zaten %100.', 1.5);
      this.emitHud();
      return;
    }

    this.reloadTimer = 0;
    this.activeUse = {
      kind: item.consumableKind,
      label: def.name,
      elapsed: 0,
      duration: def.castTime,
    };
    this.sound.playConsumableUse(item.consumableKind === 'energy_drink' || item.consumableKind === 'adrenaline');
    this.emitHud();
  }

  private completeConsumableUse(kind: ConsumableKind): void {
    const idx = this.bagItems.findIndex((b) => b.category === 'consumable' && b.consumableKind === kind && b.quantity > 0);
    if (idx === -1) return;
    const def = CONSUMABLE_DEFS[kind];
    this.bagItems[idx].quantity -= 1;
    if (this.bagItems[idx].quantity <= 0) {
      this.bagItems.splice(idx, 1);
    }

    if (def.healAmount > 0) {
      this.playerHp = Math.min(this.getPlayerMaxHp(), this.playerHp + def.healAmount);
    }
    if (def.energyAmount > 0) {
      this.playerEnergy = Math.min(100, this.playerEnergy + def.energyAmount);
    }
    if (def.shieldAmount > 0) {
      this.playerShield = Math.min(this.getPlayerMaxShield(), this.playerShield + def.shieldAmount);
      if (this.playerShield >= MISSION_CONFIG.player.shieldMinActivate) {
        this.shieldBroken = false;
      }
    }
    if (def.relayRepairAmount > 0) {
      this.relayHp = Math.min(MISSION_CONFIG.relay.maxHp, this.relayHp + def.relayRepairAmount);
    }

    this.sound.playPickup();
    this.setBanner(`${def.name} kullanıldı!`, 1.9);
    this.callbacks.onGameEvent?.({ type: 'inventory_changed' });
  }

  public equipInventoryItem(itemId: string): void {
    const idx = this.bagItems.findIndex((b) => b.id === itemId);
    if (idx === -1) return;
    const item = this.bagItems[idx];

    if (item.category === 'consumable') {
      this.useInventoryItem(itemId);
      return;
    }

    if (item.category === 'weapon' && item.weaponId) {
      const def = WEAPON_DEFS[item.weaponId];
      const prev = this.weaponSlots[this.activeWeaponSlot];
      this.weaponSlots[this.activeWeaponSlot] = {
        uid: nextLootUid('wpn'),
        weaponId: item.weaponId,
        ammoInMag: item.ammoInMag ?? def.magSize,
      };
      this.bagItems.splice(idx, 1);
      if (prev) {
        this.bagItems.push(createWeaponLootItem(prev.weaponId, prev.ammoInMag));
      }
      this.reloadTimer = 0;
      this.syncActiveWeaponVisual();
      this.sound.playWeaponSwitch();
      this.callbacks.onGameEvent?.({ type: 'inventory_changed' });
      this.emitHud();
    } else if (item.category === 'helmet') {
      const old = this.helmet;
      const nextH = createHelmetGear(item.tier);
      if (item.durability !== undefined) nextH.durability = item.durability;
      this.helmet = nextH;
      this.bagItems.splice(idx, 1);
      if (old && old.durability > 0) {
        this.bagItems.push(createArmorLootItem('helmet', old.tier, old.durability));
      }
      this.sound.playLootPickup(false);
      this.callbacks.onGameEvent?.({ type: 'inventory_changed' });
      this.emitHud();
    } else if (item.category === 'vest') {
      const old = this.vest;
      const nextV = createVestGear(item.tier);
      if (item.durability !== undefined) nextV.durability = item.durability;
      this.vest = nextV;
      this.bagItems.splice(idx, 1);
      if (old && old.durability > 0) {
        this.bagItems.push(createArmorLootItem('vest', old.tier, old.durability));
      }
      this.sound.playLootPickup(false);
      this.callbacks.onGameEvent?.({ type: 'inventory_changed' });
      this.emitHud();
    } else if (item.category === 'shield_core') {
      const prevMaxShield = this.getPlayerMaxShield();
      const old = this.shieldCore;
      this.shieldCore = createShieldCoreGear(item.tier);
      this.bagItems.splice(idx, 1);
      this.bagItems.push(createShieldCoreLootItem(old.tier));
      this.reconcileMaxVitals(this.getPlayerMaxHp(), prevMaxShield);
      this.sound.playLootPickup(true);
      this.callbacks.onGameEvent?.({ type: 'inventory_changed' });
      this.emitHud();
    }
  }

  public dropInventoryItem(itemId: string): void {
    const idx = this.bagItems.findIndex((b) => b.id === itemId);
    if (idx === -1) return;
    const item = this.bagItems[idx];
    this.bagItems.splice(idx, 1);
    const angle = Math.random() * Math.PI * 2;
    this.spawnGroundLootItem(
      this.playerX + Math.cos(angle) * 1.15,
      this.playerZ + Math.sin(angle) * 1.15,
      item,
      false,
    );
    this.callbacks.onGameEvent?.({ type: 'inventory_changed' });
    this.emitHud();
  }

  // ---- 4-Player Real-Time WebSocket Multiplayer API ----

  public connectMultiplayerRoom(params: {
    roomId: string;
    roomCode: string;
    uid: string;
    displayName: string;
    level: number;
    mapId: string;
    isHost: boolean;
    playerCount: number;
  }): void {
    this.disconnectMultiplayerRoom();
    this.multiplayerActive = true;
    this.roomCode = params.roomCode;
    this.localUid = params.uid;
    this.localDisplayName = params.displayName;
    this.localLevel = params.level;
    this.difficultyScaling = computeDifficultyScaling(params.playerCount);

    this.multiplayerClient = new MultiplayerClient({
      onRoster: (players, playerCount) => {
        this.difficultyScaling = computeDifficultyScaling(playerCount);
        const present = new Set<string>();
        for (const p of players) {
          if (p.uid === this.localUid) continue;
          present.add(p.uid);
          this.upsertRemotePlayer(p);
        }
        for (const uid of Array.from(this.remotePlayers.keys())) {
          if (!present.has(uid)) {
            this.removeRemotePlayer(uid);
          }
        }
        this.emitHud();
      },
      onPlayerState: (p) => {
        if (p.uid === this.localUid) return;
        this.upsertRemotePlayer(p);
      },
      onPlayerLeft: (uid, name) => {
        this.removeRemotePlayer(uid);
        this.setBanner(`${name} ekipten ayrıldı.`, 2.4);
        this.emitHud();
      },
      onRemoteShot: (shot) => {
        if (shot.uid === this.localUid) return;
        this.handleRemoteShotVisual(shot);
      },
      onAssistDamage: (evt) => {
        if (evt.fromUid === this.localUid) return;
        this.applySquadAssistDamage(evt);
      },
      onRoomStart: (evt) => {
        this.difficultyScaling = computeDifficultyScaling(evt.playerCount);
        this.callbacks.onMultiplayerRoomStart?.(evt.mapId, evt.playerCount);
      },
    });

    this.multiplayerClient.connect({
      roomId: params.roomId,
      uid: params.uid,
      displayName: params.displayName,
      level: params.level,
      mapId: params.mapId,
      isHost: params.isHost,
      weaponId: this.getActiveWeapon().weaponId,
      skinId: this.loadout.skinId,
      effectId: this.loadout.effectId,
      shieldStyleId: this.loadout.shieldStyleId,
    });
    this.emitHud();
  }

  public broadcastMultiplayerMatchStart(mapId: string): void {
    this.multiplayerClient?.sendStartMatch(mapId);
  }

  public startMultiplayerMatch(mapId: string, playerCount: number): void {
    this.difficultyScaling = computeDifficultyScaling(playerCount);
    this.selectLevel(mapId, true);
    this.setBanner(
      `${this.currentLevel.name} · ${this.difficultyScaling.playerCount} Kişilik Ekip (Zorluk x${this.difficultyScaling.difficultyMult.toFixed(2)})`,
      5.0,
    );
    this.emitHud();
  }

  public disconnectMultiplayerRoom(): void {
    if (this.multiplayerClient) {
      this.multiplayerClient.disconnect();
      this.multiplayerClient = null;
    }
    for (const uid of Array.from(this.remotePlayers.keys())) {
      this.removeRemotePlayer(uid);
    }
    this.multiplayerActive = false;
    this.roomCode = '';
    this.difficultyScaling = computeDifficultyScaling(1);
    this.emitHud();
  }

  private upsertRemotePlayer(p: RemoteSquadPlayer): void {
    const existing = this.remotePlayers.get(p.uid);
    if (existing) {
      existing.player = p;
      existing.rig.setWeaponArchetype(p.weaponId || 'ar_pulse');
      return;
    }
    const rig = createPlayerRig(this.shadowTex, this.track);
    rig.setSquadTint(p.slotIndex);
    rig.setWeaponArchetype(p.weaponId || 'ar_pulse');
    rig.root.position.set(p.x, 0, p.z);
    this.scene.add(rig.root);
    this.remotePlayers.set(p.uid, {
      player: p,
      rig,
      x: p.x,
      z: p.z,
      yaw: p.yaw,
      fireRecoil: 0,
    });
  }

  private removeRemotePlayer(uid: string): void {
    const ent = this.remotePlayers.get(uid);
    if (!ent) return;
    this.scene.remove(ent.rig.root);
    this.remotePlayers.delete(uid);
  }

  private handleRemoteShotVisual(shot: RemoteShotEvent): void {
    const ent = this.remotePlayers.get(shot.uid);
    if (ent) {
      ent.fireRecoil = 0.85;
    }
    const def = WEAPON_DEFS[shot.weaponId] ?? WEAPON_DEFS.ar_pulse;
    this.spawnProjectile(
      true,
      shot.ox,
      shot.oy,
      shot.oz,
      shot.dx * def.shotSpeed,
      shot.dy * def.shotSpeed,
      shot.dz * def.shotSpeed,
      Math.max(4, Math.round(def.damage * 0.35)),
      0,
    );
  }

  private applySquadAssistDamage(evt: SquadAssistDamageEvent): void {
    if (!this.isPlayingPhase()) return;
    if (evt.target === 'boss' && this.phase === 'BOSS' && this.bossState !== 'DEFEATED') {
      this.bossHp = Math.max(0, this.bossHp - Math.round(evt.damage * 0.45));
      this.bossFlinch = 0.25;
      this.spawnImpactSparks(this.bossX, 3.6, this.bossZ, 'blue', 4);
      if (this.bossHp <= 0) {
        this.onBossDefeated();
      }
      return;
    }
    // Damage nearest enemy to teammate's target coordinates
    let bestIdx = -1;
    let bestDist = 7.5;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      const d = Math.hypot(e.x - evt.tx, e.z - evt.tz);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    if (bestIdx !== -1) {
      this.damageEnemy(bestIdx, Math.max(6, Math.round(evt.damage * 0.45)));
    }
  }

  private updateRemoteSquadmates(dt: number): void {
    for (const ent of this.remotePlayers.values()) {
      const p = ent.player;
      ent.x = THREE.MathUtils.damp(ent.x, p.x, 12, dt);
      ent.z = THREE.MathUtils.damp(ent.z, p.z, 12, dt);
      const yawDiff = Math.atan2(Math.sin(p.yaw - ent.yaw), Math.cos(p.yaw - ent.yaw));
      ent.yaw += yawDiff * Math.min(1, dt * 12);
      ent.fireRecoil = Math.max(0, ent.fireRecoil - dt * 5.5);

      ent.rig.root.position.set(ent.x, 0, ent.z);
      ent.rig.root.rotation.y = ent.yaw;
      ent.rig.root.visible = p.alive;
      ent.rig.updateAnimation({
        dt,
        time: this.elapsedTotal,
        moveSpeedRatio: p.moveSpeedRatio,
        strafeRatio: 0,
        isDashing: p.isDashing,
        isCarrying: p.isCarrying,
        fireRecoil: Math.max(p.fireRecoil, ent.fireRecoil),
        aimPitch: p.pitch,
        shieldActive: p.shieldActive,
        shieldRatio: p.maxShield > 0 ? p.shield / p.maxShield : 0,
        shieldHitFlash: 0,
      });
    }

    if (this.multiplayerActive && this.multiplayerClient?.isConnected()) {
      this.mpStateSendAccum += dt;
      if (this.mpStateSendAccum >= 0.062) {
        this.mpStateSendAccum = 0;
        const activeW = this.getActiveWeapon();
        this.multiplayerClient.sendPlayerState({
          x: Number(this.playerX.toFixed(2)),
          y: 0,
          z: Number(this.playerZ.toFixed(2)),
          yaw: Number(this.playerYaw.toFixed(3)),
          pitch: Number(this.camPitch.toFixed(3)),
          moveSpeedRatio: Number(this.lastMoveSpeedRatio.toFixed(2)),
          isDashing: this.dashTimer > 0,
          isCarrying: this.relayState === 'CARRIED',
          shieldActive: this.shieldActive,
          weaponId: activeW.weaponId,
          fireRecoil: Number(this.fireRecoil.toFixed(2)),
          hp: Math.round(this.playerHp),
          maxHp: this.getPlayerMaxHp(),
          shield: Math.round(this.playerShield),
          maxShield: this.getPlayerMaxShield(),
          helmetTier: this.helmet?.tier ?? 0,
          vestTier: this.vest?.tier ?? 0,
          alive: this.playerHp > 0 && this.phase !== 'DEFEAT',
          skinId: this.loadout.skinId,
          effectId: this.loadout.effectId,
          shieldStyleId: this.loadout.shieldStyleId,
        });
      }
    }
  }

  private spawnInitialMapLoot(): void {
    const a = this.currentLevel.arena;
    const isLabyrinth = this.currentLevel.biome === 'labyrinth';
    const spots: Array<{ x: number; z: number; item: InventoryItem; airdrop?: boolean }> = isLabyrinth
      ? [
          // South spawn depot
          { x: -4.5, z: 31, item: createWeaponLootItem('smg_rapid') },
          { x: 4.5, z: 31, item: createAmmoLootItem('energy_cell', 60) },
          { x: -8, z: 22, item: createConsumableLootItem('energy_drink', 2) },
          { x: 8, z: 22, item: createArmorLootItem('vest', 2) },
          // West Labyrinth Vault (Tier 2-3 gear)
          { x: -34, z: 14, item: createWeaponLootItem('shotgun_scatter') },
          { x: -36, z: 10, item: createAmmoLootItem('plasma_shell', 16) },
          { x: -32, z: -20, item: createBackpackLootItem(2) },
          { x: -34, z: -48, item: createArmorLootItem('helmet', 3) },
          // East Labyrinth Vault (Tier 2-3 gear)
          { x: 34, z: 14, item: createWeaponLootItem('dmr_sniper') },
          { x: 36, z: 10, item: createAmmoLootItem('heavy_core', 18) },
          { x: 32, z: -20, item: createShieldCoreLootItem(2) },
          { x: 34, z: -48, item: createArmorLootItem('vest', 3) },
          // Central Citadel High-Value Drop
          { x: 0, z: -18, item: createConsumableLootItem('adrenaline', 1), airdrop: true },
          { x: -6, z: -18, item: createConsumableLootItem('medkit', 1) },
          { x: 6, z: -18, item: createConsumableLootItem('shield_cell', 2) },
          // North Wing Vault
          { x: -16, z: -56, item: createBackpackLootItem(3), airdrop: true },
          { x: 16, z: -56, item: createShieldCoreLootItem(3), airdrop: true },
        ]
      : [
          { x: a.minX + 3.2, z: this.currentLevel.sockets.A.z - 2.5, item: createWeaponLootItem('smg_rapid') },
          { x: a.maxX - 3.2, z: this.currentLevel.sockets.A.z - 2.5, item: createConsumableLootItem('energy_drink', 2) },
          { x: a.minX + 3.5, z: (this.currentLevel.sockets.A.z + this.currentLevel.sockets.B.z) * 0.5, item: createWeaponLootItem('shotgun_scatter') },
          { x: a.maxX - 3.5, z: (this.currentLevel.sockets.A.z + this.currentLevel.sockets.B.z) * 0.5, item: createArmorLootItem('vest', 2) },
          { x: a.minX + 3.2, z: this.currentLevel.sockets.B.z - 4, item: createAmmoLootItem('plasma_shell', 14) },
          { x: a.maxX - 3.2, z: this.currentLevel.sockets.B.z - 4, item: createBackpackLootItem(2) },
          { x: 0, z: this.currentLevel.sockets.B.z - 12, item: createWeaponLootItem('dmr_sniper') },
          { x: 2.5, z: this.currentLevel.sockets.B.z - 12, item: createAmmoLootItem('heavy_core', 16) },
        ];

    for (const s of spots) {
      this.spawnGroundLootItem(s.x, s.z, s.item, Boolean(s.airdrop));
    }
  }

  private spawnAirdropSupplyCrate(): void {
    const bz = this.currentLevel.sockets.B.z;
    const tier: GearTier = this.currentStage >= 6 ? 3 : 2;
    const pool: InventoryItem[] = [
      createArmorLootItem('helmet', tier),
      createArmorLootItem('vest', tier),
      createShieldCoreLootItem(tier),
      createBackpackLootItem(tier),
      createWeaponLootItem('dmr_sniper'),
      createConsumableLootItem('adrenaline', 1),
    ];
    const picked = pool[Math.floor(Math.random() * pool.length)];
    this.spawnGroundLootItem(0, bz - 7.5, picked, true);
    this.spawnGroundLootItem(1.6, bz - 7.5, createAmmoLootItem('heavy_core', 14), false);
    this.spawnGroundLootItem(-1.6, bz - 7.5, createConsumableLootItem('medkit', 1), false);
  }

  private maybeDropEnemyLoot(x: number, z: number): void {
    if (this.groundLoot.length >= 26) return;
    const r = Math.random();
    if (r > 0.58) return; // 58% chance for tactical PUBG drop

    let item: InventoryItem;
    if (r < 0.22) {
      const active = this.getActiveWeapon();
      const ammoType = WEAPON_DEFS[active.weaponId].ammoType;
      item = createAmmoLootItem(ammoType);
    } else if (r < 0.34) {
      item = createConsumableLootItem(Math.random() > 0.45 ? 'energy_drink' : 'bandage', 1);
    } else if (r < 0.44) {
      item = createConsumableLootItem(Math.random() > 0.45 ? 'shield_cell' : 'medkit', 1);
    } else if (r < 0.51) {
      const tier: GearTier = this.currentStage >= 6 ? 3 : this.currentStage >= 3 ? 2 : 1;
      item = createArmorLootItem(Math.random() > 0.5 ? 'vest' : 'helmet', tier);
    } else {
      const choices: WeaponArchetypeId[] = ['smg_rapid', 'shotgun_scatter', 'dmr_sniper', 'ar_pulse'];
      item = createWeaponLootItem(choices[Math.floor(Math.random() * choices.length)]);
    }
    this.spawnGroundLootItem(x, z, item, false);
  }

  private updateGroundLoot(dt: number): void {
    for (let i = this.groundLoot.length - 1; i >= 0; i--) {
      const gl = this.groundLoot[i];
      gl.life -= dt;
      gl.visual.bodyGroup.rotation.y += dt * (gl.isAirdrop ? 0.7 : 1.5);
      gl.visual.bodyGroup.position.y = (gl.isAirdrop ? 0.55 : 0.38) + Math.sin(this.elapsedTotal * 3.0 + i) * 0.08;
      if (gl.life <= 0) {
        this.scene.remove(gl.visual.group);
        gl.visual.dispose();
        this.groundLoot.splice(i, 1);
      }
    }
  }

  // ---- Mission Reset & State Transitions ----

  private resetMission(targetPhase: MissionPhase): void {
    this.sound.stopAllLoops();
    this.clearAllInputs();
    this.clearDynamicEntities();

    this.phase = targetPhase;
    this.defeatReason = 'NONE';
    this.paused = false;
    this.inventoryOpen = false;
    this.missionTime = 0;
    this.tookHealthDamage = false;
    this.currentStage = 1;
    this.completedWaves = 0;
    this.enemiesDefeated = 0;
    this.powerLevel = 1;
    this.stageIntermissionTimer = 0;
    this.pendingNextStage = null;
    this.statusBanner = '';
    this.statusBannerTimer = 0;
    this.pickupDropCounter = 0;

    // Restore persistent cloud inventory (or default starting PUBG kit)
    if (this.cloudInventoryBaseline) {
      this.restoreInventoryState(this.cloudInventoryBaseline);
    } else if (targetPhase === 'WAVE1_DEFEND_A' && !this.weaponSlots[0] && !this.weaponSlots[1]) {
      this.restoreInventoryState(createInitialInventoryState());
    }
    this.playerEnergy = 35;
    this.reloadTimer = 0;
    this.reloadDuration = 0;
    this.activeUse = null;
    this.syncActiveWeaponVisual();

    // Player reset
    this.playerX = this.currentLevel.playerStart.x;
    this.playerZ = this.currentLevel.playerStart.z;
    this.playerVelX = 0;
    this.playerVelZ = 0;
    this.playerYaw = 0;
    this.playerMoveYaw = 0;
    this.playerHp = this.getPlayerMaxHp();
    this.playerShield = this.getPlayerMaxShield();
    this.shieldActive = false;
    this.shieldRegenDelayTimer = 0;
    this.shieldHitFlash = 0;
    this.shieldBroken = false;
    this.previewShieldTimer = 0;
    this.fireCooldown = 0;
    this.fireRecoil = 0;
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.hitMarkerTimer = 0;
    this.damageFlash = 0;
    this.cameraRecoil = 0;

    // Camera reset behind & slightly right looking straight down the arena
    this.camYaw = 0;
    this.camPitch = MISSION_CONFIG.camera.defaultPitch;
    this.currentCamDist = MISSION_CONFIG.camera.followDistance;

    // Relay reset at Socket A
    this.relayState = 'DEPLOYED_A';
    this.relayX = this.currentLevel.sockets.A.x;
    this.relayZ = this.currentLevel.sockets.A.z;
    this.lastValidRelayX = this.relayX;
    this.lastValidRelayZ = this.relayZ;
    this.relayHp = MISSION_CONFIG.relay.maxHp;
    this.relayCharge = 0;
    this.wave1ChargeAnnounced = false;
    this.detachRelayToGround(this.relayX, this.relayZ);

    // Boss reset on far horizon (respecting massive labyrinth arena depth!)
    const isLabyrinth = this.currentLevel.biome === 'labyrinth';
    this.bossState = 'IDLE_HORIZON';
    this.bossX = MISSION_CONFIG.enemies.boss.startX;
    this.bossZ = isLabyrinth
      ? this.currentLevel.arena.minZ + 6
      : MISSION_CONFIG.enemies.boss.startZ;
    this.bossHp = Math.round(
      MISSION_CONFIG.enemies.boss.maxHp *
        this.currentLevel.modifiers.bossHpMult *
        this.difficultyScaling.bossHpMult,
    );
    this.bossStateTimer = 0;
    this.bossFlinch = 0;
    this.bossShockwaveTimer = 0;
    this.bossShockwaveDealt = false;
    this.bossRig.root.visible = true;
    this.bossRig.root.position.set(this.bossX, 0, this.bossZ);
    this.bossRig.root.rotation.y = 0;
    this.bossRig.hazardGroup.visible = false;
    this.bossRig.shockwaveRing.visible = false;

    if (targetPhase === 'WAVE1_DEFEND_A') {
      this.spawnInitialMapLoot();
      this.queueSpawns(this.currentLevel.waves.wave1);
    }

    this.syncPlayerAndCamera(0.016, true);
    this.emitHud();
  }

  private clearDynamicEntities(): void {
    for (const e of this.enemies) {
      this.scene.remove(e.visual.root);
      e.visual.dispose?.();
    }
    this.enemies = [];
    this.pendingSpawns = [];

    for (const p of this.projectiles) {
      this.scene.remove(p.mesh);
    }
    this.projectiles = [];

    for (const pk of this.pickups) {
      this.scene.remove(pk.mesh);
    }
    this.pickups = [];

    for (const gl of this.groundLoot) {
      this.scene.remove(gl.visual.group);
      gl.visual.dispose();
    }
    this.groundLoot = [];

    for (const st of this.fieldStations) {
      this.scene.remove(st.visual.group);
    }
    this.fieldStations = [];

    for (const pt of this.particles) {
      this.scene.remove(pt.mesh);
    }
    this.particles = [];
  }

  private queueSpawns(list: EnemySpawnSpec[]): void {
    const mult = this.difficultyScaling.enemyCountMult;
    for (const spec of list) {
      this.pendingSpawns.push({ spec, timer: spec.delay });
    }
    // Dynamic player-count difficulty scaling: spawn additional flanking machines for 2-4 player squads!
    if (mult > 1.05 && list.length > 0) {
      const extraCount = Math.max(1, Math.round(list.length * (mult - 1)));
      for (let i = 0; i < extraCount; i++) {
        const base = list[i % list.length];
        const offsetX = (i % 2 === 0 ? 1 : -1) * (2.6 + (i % 3) * 1.4);
        this.pendingSpawns.push({
          spec: {
            type: base.type,
            x: base.x + offsetX,
            z: base.z - 1.5,
            delay: base.delay + 1.2 + i * 0.45,
          },
          timer: base.delay + 1.2 + i * 0.45,
        });
      }
    }
  }

  private attachRelayToPlayer(): void {
    if (this.relayVisual.unitGroup.parent !== this.playerRig.carryAnchor) {
      this.playerRig.carryAnchor.add(this.relayVisual.unitGroup);
    }
    this.relayVisual.unitGroup.position.set(0, -0.58, 0);
    this.relayVisual.unitGroup.scale.setScalar(0.76);
    this.relayVisual.ringGroup.visible = false;
  }

  private detachRelayToGround(x: number, z: number): void {
    if (this.relayVisual.unitGroup.parent !== this.scene) {
      this.scene.add(this.relayVisual.unitGroup);
    }
    this.relayVisual.unitGroup.position.set(x, 0, z);
    this.relayVisual.unitGroup.scale.setScalar(1);
    this.relayVisual.ringGroup.position.set(x, 0, z);
  }

  private dropRelaySafely(): void {
    // Drop slightly in front of player if open, otherwise fallback to last valid street spot
    const fwdX = -Math.sin(this.camYaw) * 0.9;
    const fwdZ = -Math.cos(this.camYaw) * 0.9;
    let tx = this.playerX + fwdX;
    let tz = this.playerZ + fwdZ;

    if (!this.isPointValidForRelay(tx, tz)) {
      if (this.isPointValidForRelay(this.playerX, this.playerZ)) {
        tx = this.playerX;
        tz = this.playerZ;
      } else {
        tx = this.lastValidRelayX;
        tz = this.lastValidRelayZ;
      }
    }

    this.relayState = 'DROPPED';
    this.relayX = tx;
    this.relayZ = tz;
    this.lastValidRelayX = tx;
    this.lastValidRelayZ = tz;
    this.detachRelayToGround(tx, tz);
    this.sound.playRelayAction('drop');
  }

  private installRelayAtB(): void {
    this.relayState = 'DEPLOYED_B';
    this.relayX = this.currentLevel.sockets.B.x;
    this.relayZ = this.currentLevel.sockets.B.z;
    this.lastValidRelayX = this.relayX;
    this.lastValidRelayZ = this.relayZ;
    this.detachRelayToGround(this.relayX, this.relayZ);
    this.sound.playRelayAction('install');

    this.phase = 'WAVE2_DEFEND_B';
    this.currentStage = 2;
    this.queueSpawns(this.currentLevel.waves.wave2DefendB);
    this.setBanner('Röle B yuvasına kuruldu! Kısım 2 makinelerini temizle.', 4.0);
  }

  private isPointValidForRelay(x: number, z: number): boolean {
    const a = this.currentLevel.arena;
    if (x < a.minX + 0.8 || x > a.maxX - 0.8 || z < a.minZ + 2.0 || z > a.maxZ - 0.8) {
      return false;
    }
    for (const c of this.currentLevel.colliders) {
      if (x >= c.minX - 0.7 && x <= c.maxX + 0.7 && z >= c.minZ - 0.7 && z <= c.maxZ + 0.7) {
        return false;
      }
    }
    return true;
  }

  private isPlayingPhase(): boolean {
    return (
      this.phase === 'WAVE1_DEFEND_A' ||
      this.phase === 'TRANSPORT_TO_B' ||
      this.phase === 'WAVE2_DEFEND_B' ||
      this.phase === 'STAGE_COMBAT' ||
      this.phase === 'BOSS'
    );
  }

  private setBanner(text: string, duration = 3.2): void {
    this.statusBanner = text;
    this.statusBannerTimer = duration;
  }

  // ---- Main Render Loop (with Software-WebGL afterDraw Pacing) ----

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => {
        if (!this.disposed) this.tick(performance.now());
      });
    } else {
      this.frameId = requestAnimationFrame((ts) => this.tick(ts));
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private tick(now: number): void {
    if (this.disposed) return;
    const rawDt = (now - this.lastTimestamp) / 1000;
    this.lastTimestamp = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.08);
    this.elapsedTotal += dt;

    if (this.isPlayingPhase() && !this.paused) {
      this.updateGameplay(dt);
      // Silent adaptive DPR guard keeps frame times smooth on integrated GPUs without UI clutter
      if (!this.isSoftwareGl && rawDt > 0 && rawDt < 0.25) {
        this.avgFrameMs = this.avgFrameMs * 0.92 + rawDt * 1000 * 0.08;
        if (this.avgFrameMs > 26 && this.adaptiveDprScale > 0.75) {
          this.slowFrameAccum += dt;
          if (this.slowFrameAccum >= 1.8) {
            this.adaptiveDprScale = Math.max(
              0.75,
              Number((this.adaptiveDprScale - 0.15).toFixed(2)),
            );
            this.slowFrameAccum = 0;
            this.avgFrameMs = 18;
            this.applyRendererQuality();
          }
        } else {
          this.slowFrameAccum = Math.max(0, this.slowFrameAccum - dt * 0.5);
        }
      }
    } else {
      this.updateAmbientIdle(dt);
    }

    this.renderer.render(this.scene, this.camera);

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.085) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }

    this.scheduleNextFrame();
  }

  private updateAmbientIdle(dt: number): void {
    if (this.previewShieldTimer > 0) {
      this.previewShieldTimer = Math.max(0, this.previewShieldTimer - dt);
    }
    // Gentle atmospheric motion on title / pause / result screens
    const inRing = this.isPlayerInsideRelayRing();
    this.relayVisual.updateVisual({
      time: this.elapsedTotal,
      chargeRatio: this.relayCharge / 100,
      inRing,
      deployed: this.relayState === 'DEPLOYED_A' || this.relayState === 'DEPLOYED_B',
      hpRatio: this.relayHp / MISSION_CONFIG.relay.maxHp,
    });
    this.playerRig.updateAnimation({
      dt,
      time: this.elapsedTotal,
      moveSpeedRatio: 0,
      strafeRatio: 0,
      isDashing: false,
      isCarrying: this.relayState === 'CARRIED',
      fireRecoil: 0,
      aimPitch: this.camPitch,
      shieldActive: this.previewShieldTimer > 0 || this.shieldActive,
      shieldRatio: this.playerShield / this.getPlayerMaxShield(),
      shieldHitFlash: 0,
    });
    this.bossRig.updateAnim({
      dt,
      time: this.elapsedTotal,
      walking: false,
      coreOpen: this.bossState === 'VULNERABLE',
      telegraphProgress: 0,
      shockwaveProgress: 0,
      flinch: 0,
    });
    this.updateSocketVisuals();
    this.envBuild.update?.(dt, this.elapsedTotal);
    this.syncPlayerAndCamera(dt, false);
  }

  private updateGameplay(dt: number): void {
    this.missionTime += dt;
    if (this.statusBannerTimer > 0) {
      this.statusBannerTimer = Math.max(0, this.statusBannerTimer - dt);
      if (this.statusBannerTimer === 0) this.statusBanner = '';
    }
    if (this.hitMarkerTimer > 0) this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - dt);
    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - dt * 2.2);
    if (this.shieldHitFlash > 0) this.shieldHitFlash = Math.max(0, this.shieldHitFlash - dt * 2.8);
    if (this.fireCooldown > 0) this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (this.fireRecoil > 0) this.fireRecoil = Math.max(0, this.fireRecoil - dt * 6.5);
    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    if (this.cameraRecoil > 0) this.cameraRecoil = Math.max(0, this.cameraRecoil - dt * 8.0);

    // 0. PUBG Energy Boost Gauge (regenerates HP & grants +12% movement speed at >=60 Energy)
    if (this.playerEnergy > 0) {
      this.playerEnergy = Math.max(0, this.playerEnergy - 1.2 * dt);
      const hpRegenRate = this.playerEnergy >= 50 ? 4.8 : 2.4;
      if (this.playerHp < this.getPlayerMaxHp()) {
        this.playerHp = Math.min(this.getPlayerMaxHp(), this.playerHp + hpRegenRate * dt);
      }
    }
    const energySpeedMult = this.playerEnergy >= 60 ? 1.12 : 1.0;

    // 0b. Active Reload Timer
    if (this.reloadTimer > 0) {
      this.reloadTimer = Math.max(0, this.reloadTimer - dt);
      if (this.reloadTimer === 0) {
        const active = this.getActiveWeapon();
        const def = WEAPON_DEFS[active.weaponId];
        const needed = Math.max(0, def.magSize - active.ammoInMag);
        if (needed > 0) {
          const loaded = this.consumeAmmo(def.ammoType, needed);
          active.ammoInMag += loaded;
          this.callbacks.onGameEvent?.({ type: 'inventory_changed' });
        }
        this.reloadDuration = 0;
      }
    }

    // 0c. Active Timed Consumable Use Bar
    if (this.activeUse) {
      this.activeUse.elapsed += dt;
      if (this.activeUse.elapsed >= this.activeUse.duration) {
        const finishedKind = this.activeUse.kind;
        this.activeUse = null;
        this.completeConsumableUse(finishedKind);
      }
    }

    // 1. Player Movement & Dash (with Biome Speed, Cloud Agility Upgrade & Energy Speed Boost)
    const isCarrying = this.relayState === 'CARRIED';
    const mods = this.currentLevel.modifiers;
    const totalSpeedMult =
      mods.moveSpeedMult *
      this.upgradeBonuses.moveSpeedMult *
      energySpeedMult *
      (this.activeUse ? 0.55 : 1.0);
    let moveSpeedRatio = 0;
    let strafeRatio = 0;

    if (this.dashTimer > 0) {
      this.dashTimer = Math.max(0, this.dashTimer - dt);
      const step = MISSION_CONFIG.player.dashSpeed * totalSpeedMult * dt;
      this.moveCircleWithCollisions(this.dashDirX * step, this.dashDirZ * step);
      this.playerVelX = 0;
      this.playerVelZ = 0;
      moveSpeedRatio = 1.2;
    } else if (!this.inventoryOpen) {
      const move = this.getDesiredMoveWorld();
      const baseSpeed =
        MISSION_CONFIG.player.walkSpeed *
        totalSpeedMult *
        (isCarrying ? MISSION_CONFIG.player.carrySpeedMultiplier : 1);

      if (mods.lowFriction) {
        // Arctic slippery ice glide with controlled responsive damping
        const factor = move.len > 0.05 ? Math.min(1, move.len) : 0;
        const targetVx = factor > 0 ? (move.x / move.len) * baseSpeed * factor : 0;
        const targetVz = factor > 0 ? (move.z / move.len) * baseSpeed * factor : 0;
        const grip = factor > 0 ? 4.8 : 3.2;
        this.playerVelX = THREE.MathUtils.damp(this.playerVelX, targetVx, grip, dt);
        this.playerVelZ = THREE.MathUtils.damp(this.playerVelZ, targetVz, grip, dt);
        const speedMag = Math.hypot(this.playerVelX, this.playerVelZ);
        if (speedMag > 0.06) {
          this.moveCircleWithCollisions(this.playerVelX * dt, this.playerVelZ * dt);
          moveSpeedRatio = Math.min(1, speedMag / baseSpeed);
          strafeRatio = move.localRight;
          this.playerMoveYaw = Math.atan2(-this.playerVelX, -this.playerVelZ);
        }
      } else if (move.len > 0.05) {
        const factor = Math.min(1, move.len);
        const dx = (move.x / move.len) * baseSpeed * factor * dt;
        const dz = (move.z / move.len) * baseSpeed * factor * dt;
        this.moveCircleWithCollisions(dx, dz);
        moveSpeedRatio = factor;
        strafeRatio = move.localRight;
        this.playerMoveYaw = Math.atan2(-move.x, -move.z);
      }
    }
    this.lastMoveSpeedRatio = moveSpeedRatio;

    // Track last valid open arena position for relay safety recovery
    if (this.isPointValidForRelay(this.playerX, this.playerZ)) {
      this.lastValidRelayX = this.playerX;
      this.lastValidRelayZ = this.playerZ;
    }

    if (isCarrying) {
      this.relayX = this.playerX;
      this.relayZ = this.playerZ;
    }

    // 2. Player Firing (KeyF reserved for Ground Loot Pickup; firing disabled while carrying relay or inventory open!)
    const wantsFire =
      !this.inventoryOpen &&
      (this.touchFiring ||
        this.keys.has('Space') ||
        (this.mouseDown && (this.pointerLocked || !this.dragMoved)));
    if (wantsFire && !isCarrying && this.fireCooldown <= 0 && this.reloadTimer <= 0) {
      this.firePlayerWeapon();
    }

    // 3. Relay Charging Logic (fills ONLY when deployed & player inside blue ring)
    const inRing = this.isPlayerInsideRelayRing();
    if (this.phase === 'WAVE1_DEFEND_A' && this.relayState === 'DEPLOYED_A' && inRing) {
      const prev = this.relayCharge;
      this.relayCharge = Math.min(
        100,
        this.relayCharge + MISSION_CONFIG.relay.chargeRatePerSec * mods.chargeRateMult * dt,
      );
      if (prev < 100 && this.relayCharge >= 100 && !this.wave1ChargeAnnounced) {
        this.wave1ChargeAnnounced = true;
        this.sound.playRelayAction('charged');
        if (this.enemies.length > 0 || this.pendingSpawns.length > 0) {
          this.setBanner('Röle şarjı doldu! Kalan makineleri temizle.', 3.2);
        }
      }
    }

    // 4. Process Stage Intermission Timer & Pending Wave Spawns
    if (this.stageIntermissionTimer > 0) {
      this.stageIntermissionTimer = Math.max(0, this.stageIntermissionTimer - dt);
      if (this.stageIntermissionTimer === 0 && this.pendingNextStage !== null) {
        const next = this.pendingNextStage;
        this.pendingNextStage = null;
        if (next === 'BOSS') {
          this.launchBossPhase();
        } else {
          this.startCombatStage(next);
        }
      }
    }

    for (let i = this.pendingSpawns.length - 1; i >= 0; i--) {
      const p = this.pendingSpawns[i];
      p.timer -= dt;
      if (p.timer <= 0) {
        this.spawnEnemy(p.spec);
        this.pendingSpawns.splice(i, 1);
      }
    }

    // 5. Update Enemies, Boss, Projectiles, Pickups, Ground Loot, Field Stations, Particles & Remote Squadmates
    this.updateEnemies(dt);
    this.updateBoss(dt);
    this.updateProjectiles(dt);
    this.updatePickups(dt);
    this.updateGroundLoot(dt);
    this.updateFieldStations(dt);
    this.updateParticles(dt);
    this.updateRemoteSquadmates(dt);

    // 6. Check Mission Phase Transitions
    this.evaluateMissionTransitions();

    // 3b. Energy Shield Drain & Auto-Regeneration (boosted by Shield Core + Cloud Mastery Upgrade)
    if (isCarrying && this.shieldActive) {
      this.shieldActive = false;
    }
    if (this.shieldActive) {
      this.playerShield = Math.max(
        0,
        this.playerShield - MISSION_CONFIG.player.shieldActiveDrainRate * dt,
      );
      this.shieldRegenDelayTimer = 1.6;
      if (this.playerShield <= 0) {
        this.shieldActive = false;
        this.shieldBroken = true;
        this.sound.playShieldBreak();
        this.setBanner('Enerji kalkanı tükendi — yeniden dolması bekleniyor.', 2.4);
      }
    } else if (this.shieldRegenDelayTimer > 0) {
      this.shieldRegenDelayTimer = Math.max(0, this.shieldRegenDelayTimer - dt);
    } else if (this.playerShield < this.getPlayerMaxShield()) {
      const baseRate = inRing
        ? MISSION_CONFIG.player.shieldRingRegenRate
        : MISSION_CONFIG.player.shieldRegenRate;
      const rate =
        baseRate *
        this.perks.shieldRegenMult *
        this.upgradeBonuses.shieldRegenMult *
        this.shieldCore.regenMult;
      this.playerShield = Math.min(this.getPlayerMaxShield(), this.playerShield + rate * dt);
      if (this.shieldBroken && this.playerShield >= MISSION_CONFIG.player.shieldMinActivate) {
        this.shieldBroken = false;
      }
    }

    // Continuous procedural forcefield & electromagnetic relay carry hums
    this.sound.setShieldHum(this.shieldActive);
    this.sound.setRelayCarryHum(isCarrying, moveSpeedRatio);

    // 7. Update Visuals & Camera
    this.relayVisual.updateVisual({
      time: this.elapsedTotal,
      chargeRatio: this.relayCharge / 100,
      inRing,
      deployed: this.relayState === 'DEPLOYED_A' || this.relayState === 'DEPLOYED_B',
      hpRatio: this.relayHp / MISSION_CONFIG.relay.maxHp,
    });
    this.updateSocketVisuals();

    this.playerYaw = this.camYaw;
    this.playerRig.updateAnimation({
      dt,
      time: this.elapsedTotal,
      moveSpeedRatio,
      strafeRatio,
      isDashing: this.dashTimer > 0,
      isCarrying,
      fireRecoil: this.fireRecoil,
      aimPitch: this.camPitch,
      shieldActive: this.shieldActive,
      shieldRatio: this.playerShield / this.getPlayerMaxShield(),
      shieldHitFlash: this.shieldHitFlash,
    });

    this.envBuild.update?.(dt, this.elapsedTotal);
    this.syncPlayerAndCamera(dt, false);
  }

  private getDesiredMoveWorld(): { x: number; z: number; len: number; localRight: number } {
    let fwd = 0;
    let right = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) fwd += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) fwd -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) right += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) right -= 1;

    // Combine with mobile joystick
    right += this.touchMoveX;
    fwd += this.touchMoveY;

    const localLen = Math.hypot(right, fwd);
    if (localLen > 1) {
      right /= localLen;
      fwd /= localLen;
    }

    const sinY = Math.sin(this.camYaw);
    const cosY = Math.cos(this.camYaw);
    // Camera forward vector is (-sinY, -cosY), right vector is (cosY, -sinY)
    const wx = -sinY * fwd + cosY * right;
    const wz = -cosY * fwd - sinY * right;
    return { x: wx, z: wz, len: Math.hypot(wx, wz), localRight: right };
  }

  private moveCircleWithCollisions(dx: number, dz: number): void {
    const r = MISSION_CONFIG.player.radius;
    const a = this.currentLevel.arena;
    const cols = this.currentLevel.colliders;

    // X axis then Z axis for clean sliding along walls & cover
    let nx = THREE.MathUtils.clamp(this.playerX + dx, a.minX + r, a.maxX - r);
    for (const c of cols) {
      if (this.circleIntersectsAABB(nx, this.playerZ, r, c)) {
        if (dx > 0) nx = Math.min(nx, c.minX - r);
        else if (dx < 0) nx = Math.max(nx, c.maxX + r);
      }
    }
    this.playerX = nx;

    let nz = THREE.MathUtils.clamp(this.playerZ + dz, a.minZ + r, a.maxZ - r);
    for (const c of cols) {
      if (this.circleIntersectsAABB(this.playerX, nz, r, c)) {
        if (dz > 0) nz = Math.min(nz, c.minZ - r);
        else if (dz < 0) nz = Math.max(nz, c.maxZ + r);
      }
    }
    this.playerZ = nz;

    // Push out of boss body if active
    if (this.phase === 'BOSS' && this.bossState !== 'DEFEATED') {
      const minDist = r + MISSION_CONFIG.enemies.boss.radius;
      const vx = this.playerX - this.bossX;
      const vz = this.playerZ - this.bossZ;
      const dist = Math.hypot(vx, vz);
      if (dist > 0.001 && dist < minDist) {
        this.playerX = this.bossX + (vx / dist) * minDist;
        this.playerZ = this.bossZ + (vz / dist) * minDist;
      }
    }
  }

  private circleIntersectsAABB(cx: number, cz: number, r: number, box: AABB): boolean {
    const closestX = THREE.MathUtils.clamp(cx, box.minX, box.maxX);
    const closestZ = THREE.MathUtils.clamp(cz, box.minZ, box.maxZ);
    const dx = cx - closestX;
    const dz = cz - closestZ;
    return dx * dx + dz * dz < r * r;
  }

  private syncPlayerAndCamera(dt: number, instant: boolean): void {
    this.playerRig.root.position.set(this.playerX, 0, this.playerZ);
    // Separate lower body movement yaw slightly when running, keep upper aiming crisp
    this.playerRig.root.rotation.y = this.playerYaw;
    const legDelta = Math.atan2(
      Math.sin(this.playerMoveYaw - this.playerYaw),
      Math.cos(this.playerMoveYaw - this.playerYaw),
    );
    this.playerRig.hips.rotation.y = THREE.MathUtils.damp(
      this.playerRig.hips.rotation.y,
      THREE.MathUtils.clamp(legDelta * 0.42, -0.45, 0.45),
      12,
      dt,
    );
    this.playerRig.upperBody.rotation.y = -this.playerRig.hips.rotation.y;

    // Over-the-shoulder perspective camera positioned behind and slightly right of player
    const sinY = Math.sin(this.camYaw);
    const cosY = Math.cos(this.camYaw);
    const rightX = cosY;
    const rightZ = -sinY;
    const backX = sinY;
    const backZ = cosY;

    const shoulderX = this.playerX + rightX * MISSION_CONFIG.camera.shoulderOffsetX;
    const shoulderY = MISSION_CONFIG.camera.shoulderOffsetY;
    const shoulderZ = this.playerZ + rightZ * MISSION_CONFIG.camera.shoulderOffsetX;

    const pitchCos = Math.cos(this.camPitch);
    const pitchSin = Math.sin(this.camPitch);
    const maxDist = MISSION_CONFIG.camera.followDistance + this.cameraRecoil * 0.25;

    // Check camera occlusion against street boundaries and tall cover colliders
    const desiredDirX = backX * pitchCos;
    const desiredDirY = -pitchSin + 0.19;
    const desiredDirZ = backZ * pitchCos;
    const dirLen = Math.hypot(desiredDirX, desiredDirY, desiredDirZ);
    const ndx = desiredDirX / dirLen;
    const ndy = desiredDirY / dirLen;
    const ndz = desiredDirZ / dirLen;

    const safeDist = this.computeSafeCameraDistance(
      shoulderX,
      shoulderY,
      shoulderZ,
      ndx,
      ndy,
      ndz,
      maxDist,
    );
    this.currentCamDist = instant
      ? safeDist
      : THREE.MathUtils.damp(this.currentCamDist, safeDist, safeDist < this.currentCamDist ? 18 : 8, dt);

    const camX = shoulderX + ndx * this.currentCamDist;
    const camY = Math.max(0.85, shoulderY + ndy * this.currentCamDist);
    const camZ = shoulderZ + ndz * this.currentCamDist;

    this.camera.position.set(camX, camY, camZ);

    // Look down the aim vector far ahead so crosshair aligns with center screen
    const lookDist = 42;
    const lookX = shoulderX - sinY * pitchCos * lookDist;
    const lookY = shoulderY + Math.sin(this.camPitch) * lookDist - 0.85;
    const lookZ = shoulderZ - cosY * pitchCos * lookDist;
    this.camera.lookAt(lookX, lookY, lookZ);

    // Keep tight shadow frustum centered around player across wide labyrinth & narrow streets alike
    const a = this.currentLevel.arena;
    const shadowCenterX = THREE.MathUtils.clamp(this.playerX, a.minX + 8, a.maxX - 8);
    const shadowCenterZ = THREE.MathUtils.clamp(this.playerZ - 10, a.minZ + 8, a.maxZ - 6);
    const [kx, ky, kz] = this.currentLevel.lighting.keyOffset;
    this.keyLight.target.position.set(shadowCenterX, 0, shadowCenterZ);
    this.keyLight.position.set(shadowCenterX + kx, ky, shadowCenterZ + kz);
  }

  private computeSafeCameraDistance(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    maxDist: number,
  ): number {
    let best = maxDist;
    const step = 0.28;
    const margin = 0.45;
    const a = this.currentLevel.arena;
    const wallLimitX = Math.max(Math.abs(a.minX), Math.abs(a.maxX)) + 0.35;
    const rearLimitZ = a.maxZ + 0.9;
    for (let t = 0.8; t <= maxDist; t += step) {
      const px = ox + dx * t;
      const py = oy + dy * t;
      const pz = oz + dz * t;
      // Keep camera cleanly inside arena walls & rear barricade
      if (Math.abs(px) > wallLimitX || pz > rearLimitZ || pz < a.minZ - 8) {
        best = Math.max(1.35, t - margin);
        break;
      }
      let blocked = false;
      for (const c of this.currentLevel.colliders) {
        if (!c.blocksCamera) continue;
        if (
          px >= c.minX - 0.25 &&
          px <= c.maxX + 0.25 &&
          py >= c.minY &&
          py <= c.maxY + 0.25 &&
          pz >= c.minZ - 0.25 &&
          pz <= c.maxZ + 0.25
        ) {
          blocked = true;
          break;
        }
      }
      if (blocked) {
        best = Math.max(1.4, t - margin);
        break;
      }
    }
    return best;
  }

  // ---- Combat, Line-of-Sight & Projectiles ----

  private hasLineOfSight(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
  ): boolean {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dz = z1 - z0;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 0.01) return true;
    const steps = Math.min(28, Math.ceil(dist / 0.85));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const px = x0 + dx * t;
      const py = y0 + dy * t;
      const pz = z0 + dz * t;
      for (const c of this.currentLevel.colliders) {
        if (!c.blocksSight) continue;
        if (
          px >= c.minX &&
          px <= c.maxX &&
          py >= c.minY &&
          py <= c.maxY &&
          pz >= c.minZ &&
          pz <= c.maxZ
        ) {
          return false;
        }
      }
    }
    return true;
  }

  private firePlayerWeapon(): void {
    const activeWeapon = this.getActiveWeapon();
    const def = WEAPON_DEFS[activeWeapon.weaponId];

    // Check magazine ammo; auto-reload from backpack reserve if empty
    if (activeWeapon.ammoInMag <= 0) {
      if (this.getAmmoCount(def.ammoType) > 0) {
        this.triggerReload();
      } else {
        this.fireCooldown = 0.4;
        this.setBanner(`${def.shortName} mermisi bitti! Diğer silaha geç (1/2) veya cephane topla.`, 2.0);
      }
      return;
    }

    // Firing cancels any timed medkit/drink channel
    if (this.activeUse) {
      this.activeUse = null;
    }

    activeWeapon.ammoInMag = Math.max(0, activeWeapon.ammoInMag - 1);

    const effect = getBulletEffect(this.loadout.effectId);
    const powerRateScale = Math.pow(0.9, this.powerLevel - 1);
    const powerDamageScale = 1 + (this.powerLevel - 1) * 0.22;
    this.fireCooldown = def.fireCooldown * powerRateScale;
    this.fireRecoil = 1.0;
    this.cameraRecoil = def.recoil;
    this.sound.playPlayerShot(effect.soundPitchMult * def.soundPitch, effect.id);

    // Compute world muzzle position
    this.playerRig.root.updateMatrixWorld(true);
    this.playerRig.muzzlePoint.getWorldPosition(_vecA);

    // Center-screen camera ray target
    this.camera.getWorldDirection(_camDir);
    _rayOrigin.copy(this.camera.position);
    let coverDist = 75;
    let hitStatic = false;

    // 1. Find closest ground/cover occlusion along center crosshair ray
    for (let t = 1.6; t <= 75; t += 0.65) {
      const px = _rayOrigin.x + _camDir.x * t;
      const py = _rayOrigin.y + _camDir.y * t;
      const pz = _rayOrigin.z + _camDir.z * t;
      if (py <= 0.05) {
        coverDist = t;
        hitStatic = true;
        break;
      }
      let hitWall = false;
      for (const c of this.currentLevel.colliders) {
        if (!c.blocksSight) continue;
        if (
          px >= c.minX &&
          px <= c.maxX &&
          py >= c.minY &&
          py <= c.maxY &&
          pz >= c.minZ &&
          pz <= c.maxZ
        ) {
          hitWall = true;
          break;
        }
      }
      if (hitWall) {
        coverDist = t;
        hitStatic = true;
        break;
      }
    }

    // 2. Exact camera-ray convergence against active enemies (fixes parallax undershoot on flying scouts!)
    let lockedTarget = false;
    let bestTargetDist = coverDist;

    for (const e of this.enemies) {
      const cy = e.type === 'scout' ? e.visual.bodyGroup.position.y : 1.05;
      const ocX = e.x - _rayOrigin.x;
      const ocY = cy - _rayOrigin.y;
      const ocZ = e.z - _rayOrigin.z;
      const proj = ocX * _camDir.x + ocY * _camDir.y + ocZ * _camDir.z;
      if (proj <= 1.2 || proj >= bestTargetDist) continue;

      const perpSq = ocX * ocX + ocY * ocY + ocZ * ocZ - proj * proj;
      const convR = e.radius + (e.type === 'scout' ? 0.72 : 0.42);
      if (perpSq <= convR * convR) {
        if (this.hasLineOfSight(_vecA.x, _vecA.y, _vecA.z, e.x, cy, e.z)) {
          bestTargetDist = proj;
          _vecB.set(e.x, cy, e.z);
          lockedTarget = true;
        }
      }
    }

    // Also test camera-ray convergence against Boss torso/core
    if (this.phase === 'BOSS' && this.bossState !== 'DEFEATED') {
      const ocX = this.bossX - _rayOrigin.x;
      const ocZ = this.bossZ - _rayOrigin.z;
      const approxT = Math.max(2, ocX * _camDir.x + ocZ * _camDir.z);
      if (approxT < bestTargetDist) {
        const rayY = THREE.MathUtils.clamp(_rayOrigin.y + _camDir.y * approxT, 1.4, 6.4);
        const ocY = rayY - _rayOrigin.y;
        const proj = ocX * _camDir.x + ocY * _camDir.y + ocZ * _camDir.z;
        if (proj > 1.5 && proj < bestTargetDist) {
          const perpSq = ocX * ocX + ocY * ocY + ocZ * ocZ - proj * proj;
          if (perpSq <= 2.65 * 2.65 && this.hasLineOfSight(_vecA.x, _vecA.y, _vecA.z, this.bossX, rayY, this.bossZ)) {
            bestTargetDist = proj;
            _vecB.set(this.bossX, rayY, this.bossZ);
            lockedTarget = true;
          }
        }
      }
    }

    if (!lockedTarget) {
      // When aiming into open sky (no wall/ground hit), converge at mid-arena combat distance (24m)
      // instead of 68m so leading shots at aerial scouts stay dead-on the crosshair!
      const fallbackDist = hitStatic ? coverDist : 24;
      _vecB.copy(_rayOrigin).addScaledVector(_camDir, fallbackDist);
    }

    // Touch-only gentle aim assist toward visible enemy (strictly blocked by cover colliders!)
    if (!lockedTarget && this.isTouchDevice) {
      let bestDot = 0.984;
      let assistTarget: THREE.Vector3 | null = null;

      for (const e of this.enemies) {
        const ey = e.type === 'scout' ? e.visual.bodyGroup.position.y : 1.05;
        _vecC.set(e.x - _rayOrigin.x, ey - _rayOrigin.y, e.z - _rayOrigin.z);
        const len = _vecC.length();
        if (len > 48 || len < 1) continue;
        _vecC.divideScalar(len);
        const dot = _vecC.dot(_camDir);
        if (dot > bestDot && this.hasLineOfSight(_vecA.x, _vecA.y, _vecA.z, e.x, ey, e.z)) {
          bestDot = dot;
          assistTarget = new THREE.Vector3(e.x, ey, e.z);
        }
      }

      if (this.phase === 'BOSS' && this.bossState !== 'DEFEATED') {
        const by = 4.6;
        _vecC.set(this.bossX - _rayOrigin.x, by - _rayOrigin.y, this.bossZ - _rayOrigin.z);
        const len = _vecC.length();
        if (len > 1 && len < 55) {
          _vecC.divideScalar(len);
          const dot = _vecC.dot(_camDir);
          if (dot > bestDot && this.hasLineOfSight(_vecA.x, _vecA.y, _vecA.z, this.bossX, by, this.bossZ)) {
            assistTarget = new THREE.Vector3(this.bossX, by, this.bossZ);
          }
        }
      }

      if (assistTarget) {
        _vecB.copy(assistTarget);
      }
    }

    _rayDir.copy(_vecB).sub(_vecA).normalize();
    const dmgPerPellet = Math.max(
      2,
      Math.round(def.damage * powerDamageScale * this.perks.damageMult * this.upgradeBonuses.damageMult),
    );

    for (let pIdx = 0; pIdx < def.pellets; pIdx++) {
      let dx = _rayDir.x;
      let dy = _rayDir.y;
      let dz = _rayDir.z;
      if (def.spread > 0) {
        dx += (Math.random() - 0.5) * def.spread * 2;
        dy += (Math.random() - 0.5) * def.spread * 1.4;
        dz += (Math.random() - 0.5) * def.spread * 2;
        const nLen = Math.hypot(dx, dy, dz) || 1;
        dx /= nLen;
        dy /= nLen;
        dz /= nLen;
      }
      this.spawnProjectile(
        true,
        _vecA.x,
        _vecA.y,
        _vecA.z,
        dx * def.shotSpeed,
        dy * def.shotSpeed,
        dz * def.shotSpeed,
        dmgPerPellet,
        0,
      );
    }

    if (this.multiplayerActive && this.multiplayerClient?.isConnected()) {
      this.multiplayerClient.sendShot({
        ox: Number(_vecA.x.toFixed(2)),
        oy: Number(_vecA.y.toFixed(2)),
        oz: Number(_vecA.z.toFixed(2)),
        dx: Number(_rayDir.x.toFixed(3)),
        dy: Number(_rayDir.y.toFixed(3)),
        dz: Number(_rayDir.z.toFixed(3)),
        weaponId: activeWeapon.weaponId,
        effectId: this.loadout.effectId,
      });
    }

    // Auto-start reload when magazine empties and reserve ammo exists
    if (activeWeapon.ammoInMag <= 0 && this.getAmmoCount(def.ammoType) > 0) {
      this.triggerReload();
    }
  }

  private spawnProjectile(
    fromPlayer: boolean,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    damage: number,
    relayDamage: number,
  ): void {
    let mesh: THREE.Object3D;
    let haloMesh: THREE.Mesh | undefined;

    if (fromPlayer) {
      const effect = getBulletEffect(this.loadout.effectId);
      const lenScale = effect.boltLength / 1.65;
      const radScale = effect.boltRadius / 0.075;

      const group = new THREE.Group();
      const coreBolt = new THREE.Mesh(this.projGeo, this.playerProjMat);
      coreBolt.scale.set(radScale, radScale, lenScale);
      group.add(coreBolt);

      const outerGlow = new THREE.Mesh(this.projGeo, this.playerProjOuterMat);
      outerGlow.scale.set(radScale * 1.95, radScale * 1.95, lenScale * 1.08);
      group.add(outerGlow);

      if (effect.hasHaloRing) {
        haloMesh = new THREE.Mesh(this.projHaloGeo, this.playerProjOuterMat);
        haloMesh.position.z = 0.28;
        group.add(haloMesh);
      }

      mesh = group;
    } else {
      const enemyBolt = new THREE.Mesh(this.projGeo, this.enemyProjMat);
      enemyBolt.scale.set(1.5, 1.5, 0.85);
      mesh = enemyBolt;
    }

    mesh.position.set(x, y, z);
    _vecC.set(x + vx, y + vy, z + vz);
    mesh.lookAt(_vecC);
    this.scene.add(mesh);

    this.projectiles.push({
      fromPlayer,
      mesh,
      haloMesh,
      x,
      y,
      z,
      vx,
      vy,
      vz,
      damage,
      relayDamage,
      life: 1.85,
    });
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      const prevX = p.x;
      const prevY = p.y;
      const prevZ = p.z;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.mesh.position.set(p.x, p.y, p.z);
      if (p.haloMesh) {
        p.haloMesh.rotation.z += dt * 16;
      }

      const midX = (prevX + p.x) * 0.5;
      const midY = (prevY + p.y) * 0.5;
      const midZ = (prevZ + p.z) * 0.5;

      const arena = this.currentLevel.arena;
      const projLimitX = Math.max(Math.abs(arena.minX), Math.abs(arena.maxX)) + 4.0;
      let remove =
        p.life <= 0 ||
        p.y <= 0.04 ||
        Math.abs(p.x) > projLimitX ||
        p.z < arena.minZ - 14 ||
        p.z > arena.maxZ + 8;

      // Cover obstacle hit test (check midpoint + endpoint to prevent tunneling)
      if (!remove) {
        for (const c of this.currentLevel.colliders) {
          if (!c.blocksSight) continue;
          const hitMid =
            midX >= c.minX && midX <= c.maxX &&
            midY >= c.minY && midY <= c.maxY &&
            midZ >= c.minZ && midZ <= c.maxZ;
          const hitEnd =
            p.x >= c.minX && p.x <= c.maxX &&
            p.y >= c.minY && p.y <= c.maxY &&
            p.z >= c.minZ && p.z <= c.maxZ;
          if (hitMid || hitEnd) {
            this.spawnImpactSparks(hitMid ? midX : p.x, hitMid ? midY : p.y, hitMid ? midZ : p.z, p.fromPlayer ? 'custom' : 'coral', 5);
            remove = true;
            break;
          }
        }
      }

      if (!remove && p.fromPlayer) {
        // Test enemy hits using live visual Y (for bobbing scouts) + swept midpoint anti-tunneling
        for (let ei = this.enemies.length - 1; ei >= 0; ei--) {
          const e = this.enemies[ei];
          const centerY = e.type === 'scout' ? e.visual.bodyGroup.position.y : 1.05;
          const hitR = e.radius + (e.type === 'scout' ? 0.56 : 0.38);
          const hitRSq = hitR * hitR;
          const distEndSq =
            (p.x - e.x) * (p.x - e.x) +
            (p.y - centerY) * (p.y - centerY) +
            (p.z - e.z) * (p.z - e.z);
          const distMidSq =
            (midX - e.x) * (midX - e.x) +
            (midY - centerY) * (midY - centerY) +
            (midZ - e.z) * (midZ - e.z);
          if (distEndSq <= hitRSq || distMidSq <= hitRSq) {
            this.damageEnemy(ei, p.damage);
            this.spawnImpactSparks(e.x, centerY, e.z, 'custom', 7);
            remove = true;
            break;
          }
        }

        // Test Boss hit
        if (!remove && this.phase === 'BOSS' && this.bossState !== 'DEFEATED') {
          const dx = p.x - this.bossX;
          const dz = p.z - this.bossZ;
          if (dx * dx + dz * dz <= 2.45 * 2.45 && p.y >= 0.4 && p.y <= 7.2) {
            const isCoreOpen = this.bossState === 'VULNERABLE';
            const mult = isCoreOpen
              ? MISSION_CONFIG.enemies.boss.coreDamageMultiplier
              : MISSION_CONFIG.enemies.boss.armoredDamageMultiplier;
            const dmg = Math.max(2, Math.round(p.damage * mult));
            this.bossHp = Math.max(0, this.bossHp - dmg);
            this.bossFlinch = isCoreOpen ? 0.85 : 0.25;
            this.hitMarkerTimer = 0.16;
            this.hitMarkerCrit = isCoreOpen;
            this.sound.playHit(isCoreOpen);
            this.spawnImpactSparks(p.x, p.y, p.z, isCoreOpen ? 'gold' : 'blue', isCoreOpen ? 9 : 4);

            if (!isCoreOpen && this.statusBannerTimer <= 0) {
              this.setBanner('Zırh kapalı — darbeden sıyrıl ve çekirdek açılınca ateş et!', 2.2);
            }

            if (this.multiplayerActive && this.multiplayerClient?.isConnected()) {
              this.multiplayerClient.sendAssistDamage({
                damage: dmg,
                target: 'boss',
                tx: this.bossX,
                tz: this.bossZ,
              });
            }

            if (this.bossHp <= 0) {
              this.onBossDefeated();
            }
            remove = true;
          }
        }
      } else if (!remove && !p.fromPlayer) {
        // Enemy bolt vs Player
        const pdx = p.x - this.playerX;
        const pdy = p.y - 1.1;
        const pdz = p.z - this.playerZ;
        if (pdx * pdx + pdz * pdz <= 0.72 * 0.72 && Math.abs(pdy) <= 0.95) {
          this.damagePlayer(p.damage, false);
          this.spawnImpactSparks(p.x, p.y, p.z, 'blue', 5);
          remove = true;
        }

        // Enemy bolt vs Deployed/Dropped Relay
        if (!remove && this.relayState !== 'CARRIED') {
          const rdx = p.x - this.relayX;
          const rdz = p.z - this.relayZ;
          if (rdx * rdx + rdz * rdz <= 0.75 * 0.75 && p.y <= 1.55) {
            this.damageRelay(p.relayDamage);
            this.spawnImpactSparks(p.x, p.y, p.z, 'blue', 5);
            remove = true;
          }
        }
      }

      if (remove) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private damagePlayer(rawAmount: number, isBossShockwave: boolean): void {
    if (!this.isPlayingPhase()) return;
    // Brief dodge i-frame feel during peak dash against minor shots
    if (this.dashTimer > 0.08 && !isBossShockwave) return;

    let amount = rawAmount;
    // Blue relay ring softens weak enemy bolts, NEVER blocks boss shockwave!
    if (!isBossShockwave && this.isPlayerInsideRelayRing()) {
      amount *= 1 - MISSION_CONFIG.relay.ringDamageReduction;
    }
    // Never one-shot player while carrying relay
    if (this.relayState === 'CARRIED' && !isBossShockwave) {
      amount = Math.min(amount, MISSION_CONFIG.player.carryDamageCapPerHit);
    }

    // Active Energy Shield Dome absorbs 65% of incoming damage (even Boss shockwaves!)
    if (this.shieldActive && this.playerShield > 0) {
      amount *= MISSION_CONFIG.player.shieldActiveDamageMult;
    }

    let remainingDmg = Math.max(1, Math.round(amount));
    this.shieldRegenDelayTimer = MISSION_CONFIG.player.shieldRegenDelay;

    // Personal Energy Shield absorbs damage first before touching Görevli Canı
    if (this.playerShield > 0) {
      const absorbed = Math.min(this.playerShield, remainingDmg);
      this.playerShield = Math.max(0, this.playerShield - absorbed);
      remainingDmg -= absorbed;
      if (absorbed > 0) {
        this.callbacks.onGameEvent?.({ type: 'shield_absorb', amount: absorbed });
      }
      this.shieldHitFlash = isBossShockwave ? 1.0 : 0.72;
      this.spawnImpactSparks(this.playerX, 1.15, this.playerZ, 'shield', 8);

      if (this.playerShield <= 0) {
        this.shieldActive = false;
        this.shieldBroken = true;
        this.sound.playShieldBreak();
        if (this.statusBannerTimer <= 0) {
          this.setBanner('Enerji kalkanı kırıldı! Siper alıp dolmasını bekle.', 2.2);
        }
      } else {
        this.sound.playShieldHit(isBossShockwave);
      }
    }

    if (remainingDmg > 0) {
      // PUBG Helmet + Armored Vest durability & damage reduction before touching health!
      let armorMitigation = 0;
      if (this.helmet && this.helmet.durability > 0) armorMitigation += this.helmet.reduction;
      if (this.vest && this.vest.durability > 0) armorMitigation += this.vest.reduction;
      armorMitigation = Math.min(0.62, armorMitigation);

      if (armorMitigation > 0) {
        const reduced = Math.max(1, Math.round(remainingDmg * (1 - armorMitigation)));
        const armorWear = Math.max(2, remainingDmg - reduced + 2);
        if (this.vest && this.vest.durability > 0) {
          this.vest.durability = Math.max(0, this.vest.durability - Math.ceil(armorWear * 0.7));
          if (this.vest.durability <= 0) {
            this.setBanner(`${this.vest.name} parçalandı! Yeni zırh yeleği bul.`, 2.4);
            this.vest = null;
          }
        }
        if (this.helmet && this.helmet.durability > 0) {
          this.helmet.durability = Math.max(0, this.helmet.durability - Math.ceil(armorWear * 0.45));
          if (this.helmet.durability <= 0) {
            this.setBanner(`${this.helmet.name} kırıldı!`, 2.2);
            this.helmet = null;
          }
        }
        remainingDmg = reduced;
      }

      this.tookHealthDamage = true;
      this.playerHp = Math.max(0, this.playerHp - remainingDmg);
      this.damageFlash = isBossShockwave ? 0.95 : 0.48;
      if (this.playerHp <= 0) {
        this.triggerDefeat('PLAYER_DOWN');
      }
    }
  }

  private damageRelay(amount: number): void {
    if (!this.isPlayingPhase()) return;
    this.relayHp = Math.max(0, this.relayHp - Math.round(amount));
    if (this.relayHp <= 0) {
      this.triggerDefeat('RELAY_DESTROYED');
    }
  }

  private triggerDefeat(reason: DefeatReason): void {
    this.phase = 'DEFEAT';
    this.defeatReason = reason;
    clearSavedSession();
    this.callbacks.onSavedSessionCleared?.();
    this.clearAllInputs();
    if (document.pointerLockElement === this.renderer?.domElement) {
      try {
        document.exitPointerLock?.();
      } catch {
        // ignore
      }
    }
    this.sound.stopAllLoops();
    this.sound.playOutcome(false);
    this.emitHud();
  }

  // ---- Enemies & Boss AI ----

  private findClearSpawnPoint(rawX: number, rawZ: number, clearance: number): { x: number; z: number } {
    const a = this.currentLevel.arena;
    const minX = a.minX + clearance;
    const maxX = a.maxX - clearance;
    const minZ = a.minZ + 1.5;
    const maxZ = a.maxZ - 1.5;
    const baseX = THREE.MathUtils.clamp(rawX, minX, maxX);
    const baseZ = THREE.MathUtils.clamp(rawZ, minZ, maxZ);

    const isClear = (cx: number, cz: number): boolean => {
      if (cx < minX || cx > maxX || cz < minZ || cz > maxZ) return false;
      for (const c of this.currentLevel.colliders) {
        if (this.circleIntersectsAABB(cx, cz, clearance, c)) return false;
      }
      return true;
    };

    if (isClear(baseX, baseZ)) {
      return { x: baseX, z: baseZ };
    }

    // Try expanding rings of clean offsets around the desired spot
    for (let ring = 1; ring <= 6; ring++) {
      const r = ring * 1.45;
      for (let k = 0; k < 12; k++) {
        const ang = (k / 12) * Math.PI * 2;
        const tx = baseX + Math.cos(ang) * r;
        const tz = baseZ + Math.sin(ang) * r;
        if (isClear(tx, tz)) {
          return { x: tx, z: tz };
        }
      }
    }

    // Ultimate fallback: center lane at baseZ
    return { x: 0, z: baseZ };
  }

  private findBlockingCollider(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
  ): AABB | null {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dz = z1 - z0;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 0.01) return null;
    const steps = Math.min(24, Math.ceil(dist / 0.9));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const px = x0 + dx * t;
      const py = y0 + dy * t;
      const pz = z0 + dz * t;
      for (const c of this.currentLevel.colliders) {
        if (!c.blocksSight) continue;
        if (
          px >= c.minX &&
          px <= c.maxX &&
          py >= c.minY &&
          py <= c.maxY &&
          pz >= c.minZ &&
          pz <= c.maxZ
        ) {
          return c;
        }
      }
    }
    return null;
  }

  private chooseFlankDirection(e: ActiveEnemy, blocker: AABB): number {
    const a = this.currentLevel.arena;
    const pad = e.radius + 1.15;
    const leftEdge = blocker.minX - pad;
    const rightEdge = blocker.maxX + pad;
    const leftValid = leftEdge > a.minX + 0.4;
    const rightValid = rightEdge < a.maxX - 0.4;
    if (leftValid && !rightValid) return -1;
    if (rightValid && !leftValid) return 1;
    // Pick the closer open flank side around the block
    const distLeft = Math.abs(e.x - leftEdge);
    const distRight = Math.abs(rightEdge - e.x);
    return distLeft <= distRight ? -1 : 1;
  }

  private spawnEnemy(spec: EnemySpawnSpec): void {
    const isScout = spec.type === 'scout';
    const cfg = isScout ? MISSION_CONFIG.enemies.scout : MISSION_CONFIG.enemies.walker;
    const spawnPos = this.findClearSpawnPoint(spec.x, spec.z, cfg.radius + 0.65);

    const visual = isScout
      ? createScoutSphereVisual(this.shadowTex, this.track)
      : createWalkerEnemyVisual(this.shadowTex, this.track);
    visual.root.position.set(spawnPos.x, 0, spawnPos.z);
    this.scene.add(visual.root);

    const scaledHp = Math.round(
      cfg.maxHp *
        this.currentLevel.modifiers.enemyHpMult *
        this.difficultyScaling.enemyHpMult,
    );
    this.enemies.push({
      id: this.nextEnemyId++,
      type: spec.type,
      x: spawnPos.x,
      y: isScout ? MISSION_CONFIG.enemies.scout.hoverHeight : 0,
      z: spawnPos.z,
      hp: scaledHp,
      maxHp: scaledHp,
      radius: cfg.radius,
      fireTimer: 0.9 + Math.random() * 0.9,
      telegraphTimer: 0,
      flinchTimer: 0,
      strafeDir: Math.random() > 0.5 ? 1 : -1,
      avoidDir: spawnPos.x >= 0 ? -1 : 1,
      avoidTimer: 0,
      stuckTimer: 0,
      lastCheckX: spawnPos.x,
      lastCheckZ: spawnPos.z,
      visual,
    });
  }

  private damageEnemy(idx: number, damage: number): void {
    const e = this.enemies[idx];
    e.hp -= damage;
    e.flinchTimer = 0.2;
    this.hitMarkerTimer = 0.14;
    this.hitMarkerCrit = false;
    this.sound.playHit(false);

    if (this.multiplayerActive && this.multiplayerClient?.isConnected()) {
      this.multiplayerClient.sendAssistDamage({
        damage,
        target: 'enemy',
        tx: e.x,
        tz: e.z,
      });
    }

    if (e.hp <= 0) {
      this.sound.playEnemyDestroyed(false);
      const hitY = e.type === 'scout' ? e.visual.bodyGroup.position.y : 1.0;
      this.spawnImpactSparks(e.x, hitY, e.z, 'coral', 14);
      this.maybeDropPickup(e.x, e.z);
      this.maybeDropEnemyLoot(e.x, e.z);
      this.scene.remove(e.visual.root);
      e.visual.dispose?.();
      this.enemies.splice(idx, 1);
      this.enemiesDefeated += 1;
      this.callbacks.onGameEvent?.({
        type: 'kill',
        difficultyMult: this.difficultyScaling.difficultyMult,
      });
    }
  }

  private maybeDropPickup(x: number, z: number): void {
    this.pickupDropCounter += 1;
    // Sparse, meaningful drops — never clutters street with random boxes
    if (this.pickupDropCounter % 2 !== 0) return;
    if (this.pickups.length >= 3) return;

    const playerRatio = this.playerHp / this.getPlayerMaxHp();
    const relayRatio = this.relayHp / MISSION_CONFIG.relay.maxHp;
    const kind: 'health' | 'relay_repair' =
      relayRatio < playerRatio - 0.08 ? 'relay_repair' : 'health';

    const clearPos = this.findClearSpawnPoint(x, z, 0.85);
    const mesh = createPickupVisual(kind, this.track);
    mesh.position.set(clearPos.x, 0, clearPos.z);
    this.scene.add(mesh);
    this.pickups.push({
      kind,
      mesh,
      x: clearPos.x,
      z: clearPos.z,
      life: MISSION_CONFIG.pickups.lifetime,
    });
  }

  private updateEnemies(dt: number): void {
    for (let idx = 0; idx < this.enemies.length; idx++) {
      const e = this.enemies[idx];
      if (e.flinchTimer > 0) e.flinchTimer = Math.max(0, e.flinchTimer - dt);
      if (e.avoidTimer > 0) e.avoidTimer = Math.max(0, e.avoidTimer - dt);

      // Decide target: alternate pressure between Player and Deployed Relay
      const targetRelay =
        this.relayState !== 'CARRIED' &&
        e.id % 3 === 0 &&
        Math.hypot(e.x - this.relayX, e.z - this.relayZ) <
          Math.hypot(e.x - this.playerX, e.z - this.playerZ) + 4.5;

      const tx = targetRelay ? this.relayX : this.playerX;
      const tz = targetRelay ? this.relayZ : this.playerZ;
      const ty = targetRelay ? 0.85 : 1.1;

      const dx = tx - e.x;
      const dz = tz - e.z;
      const dist = Math.hypot(dx, dz) || 0.001;
      const nx = dx / dist;
      const nz = dz / dist;

      // Face target (model front is -Z)
      const desiredYaw = Math.atan2(-nx, -nz);
      e.visual.root.rotation.y = desiredYaw;

      let moveSpeed = 0;
      if (e.type === 'walker') {
        const cfg = MISSION_CONFIG.enemies.walker;
        const blocker = this.findBlockingCollider(e.x, 1.15, e.z, tx, ty, tz);
        const hasLos = blocker === null;

        // If a cover block is between the walker and its target, actively flank around it!
        if (!hasLos && e.avoidTimer <= 0) {
          e.avoidDir = this.chooseFlankDirection(e, blocker);
          e.avoidTimer = 0.95;
        }

        let vx = 0;
        let vz = 0;
        if (e.avoidTimer > 0) {
          // Strong lateral flanking around obstacles with gentle forward pressure
          vx = e.avoidDir * cfg.speed * 0.95 + nx * cfg.speed * 0.25;
          vz = nz * cfg.speed * 0.55;
        } else if (dist > cfg.preferredRange) {
          vx = nx * cfg.speed;
          vz = nz * cfg.speed;
        } else if (dist < 4.5) {
          vx = -nx * cfg.speed * 0.5;
          vz = -nz * cfg.speed * 0.5;
        } else {
          // Slight lateral strafe for dynamic silhouette
          vx = -nz * e.strafeDir * cfg.speed * 0.45;
          vz = nx * e.strafeDir * cfg.speed * 0.45;
        }

        // Gentle separation from nearby walkers so they don't stack behind cover
        for (let otherIdx = 0; otherIdx < this.enemies.length; otherIdx++) {
          if (otherIdx === idx) continue;
          const other = this.enemies[otherIdx];
          if (other.type !== 'walker') continue;
          const sx = e.x - other.x;
          const sz = e.z - other.z;
          const sDist = Math.hypot(sx, sz);
          if (sDist > 0.01 && sDist < 1.55) {
            const push = (1.55 - sDist) * 2.4;
            vx += (sx / sDist) * push;
            vz += (sz / sDist) * push;
          }
        }

        this.moveEnemyWithCollisions(e, vx * dt, vz * dt);
        moveSpeed = Math.hypot(vx, vz);

        // Anti-stuck watchdog: if walker made negligible progress while lacking LOS or advancing, detour cleanly to center lane
        e.stuckTimer += dt;
        if (e.stuckTimer >= 0.85) {
          const moved = Math.hypot(e.x - e.lastCheckX, e.z - e.lastCheckZ);
          if (moved < 0.38 && (!hasLos || dist > cfg.preferredRange)) {
            e.avoidDir = e.x >= 0 ? -1 : 1;
            e.avoidTimer = 1.35;
            e.strafeDir = e.avoidDir;
          }
          e.lastCheckX = e.x;
          e.lastCheckZ = e.z;
          e.stuckTimer = 0;
        }

        e.fireTimer -= dt;
        if (e.fireTimer <= 0 && dist <= cfg.fireRange) {
          if (hasLos) {
            e.fireTimer = cfg.fireCooldown + Math.random() * 0.4;
            this.fireEnemyBolt(e, tx, ty, tz, cfg.projectileSpeed, cfg.damage, cfg.relayDamage, false);
          } else {
            e.fireTimer = 0.35;
          }
        }
      } else {
        // Hovering Scout Sphere: smoothly floats, avoids tall monoliths/pillars, pauses to telegraph before shooting
        const cfg = MISSION_CONFIG.enemies.scout;
        const liveY = e.visual.bodyGroup.position.y || e.y;
        const blocker = this.findBlockingCollider(e.x, liveY, e.z, tx, ty, tz);
        const hasLos = blocker === null;

        if (e.telegraphTimer > 0) {
          e.telegraphTimer -= dt;
          if (e.telegraphTimer <= 0) {
            this.fireEnemyBolt(e, tx, ty, tz, cfg.projectileSpeed, cfg.damage, cfg.relayDamage, true);
            e.fireTimer = cfg.fireCooldown + Math.random() * 0.5;
          }
        } else {
          const idealDist = 15.5;
          let vx = -nz * e.strafeDir * cfg.speed * 0.6;
          let vz = nx * e.strafeDir * cfg.speed * 0.6;
          if (!hasLos) {
            // Pull scout smoothly out from behind tall biome pillars toward open lane
            const sideDir = this.chooseFlankDirection(e, blocker);
            vx = sideDir * cfg.speed * 0.95;
            vz = nz * cfg.speed * 0.55;
          } else if (dist > idealDist) {
            vx += nx * cfg.speed * 0.72;
            vz += nz * cfg.speed * 0.72;
          } else if (dist < 8.5) {
            vx -= nx * cfg.speed * 0.5;
            vz -= nz * cfg.speed * 0.5;
          }
          e.x = THREE.MathUtils.clamp(
            e.x + vx * dt,
            this.currentLevel.arena.minX + 1.1,
            this.currentLevel.arena.maxX - 1.1,
          );
          e.z = THREE.MathUtils.clamp(
            e.z + vz * dt,
            this.currentLevel.arena.minZ + 2,
            this.currentLevel.arena.maxZ - 2,
          );
          moveSpeed = Math.hypot(vx, vz);

          e.fireTimer -= dt;
          if (e.fireTimer <= 0 && dist <= cfg.fireRange) {
            if (hasLos) {
              e.telegraphTimer = cfg.telegraphDuration;
            } else {
              e.fireTimer = 0.35;
            }
          }
        }
      }

      e.visual.root.position.set(e.x, 0, e.z);
      const telegraphRatio =
        e.type === 'scout' && e.telegraphTimer > 0
          ? 1 - e.telegraphTimer / MISSION_CONFIG.enemies.scout.telegraphDuration
          : 0;
      e.visual.updateAnim(dt, this.elapsedTotal, moveSpeed, e.flinchTimer * 5, telegraphRatio);
    }
  }

  private moveEnemyWithCollisions(e: ActiveEnemy, dx: number, dz: number): void {
    const a = this.currentLevel.arena;
    const pad = e.radius + 0.16;
    let nx = THREE.MathUtils.clamp(e.x + dx, a.minX + e.radius, a.maxX - e.radius);
    let nz = THREE.MathUtils.clamp(e.z + dz, a.minZ + e.radius, a.maxZ - e.radius);
    let hitBlocker: AABB | null = null;

    for (const c of this.currentLevel.colliders) {
      if (this.circleIntersectsAABB(nx, e.z, pad, c)) {
        nx = e.x;
        hitBlocker = c;
      }
      if (this.circleIntersectsAABB(nx, nz, pad, c)) {
        nz = e.z;
        hitBlocker = c;
      }
    }

    // Hard depenetration pass: guarantees no walker can EVER stay lodged inside a cover block
    for (const c of this.currentLevel.colliders) {
      if (this.circleIntersectsAABB(nx, nz, pad, c)) {
        const pushLeft = Math.abs(nx - (c.minX - pad));
        const pushRight = Math.abs(c.maxX + pad - nx);
        const pushBack = Math.abs(nz - (c.minZ - pad));
        const pushFront = Math.abs(c.maxZ + pad - nz);
        const minPush = Math.min(pushLeft, pushRight, pushBack, pushFront);
        if (minPush === pushLeft) nx = c.minX - pad;
        else if (minPush === pushRight) nx = c.maxX + pad;
        else if (minPush === pushBack) nz = c.minZ - pad;
        else nz = c.maxZ + pad;
        hitBlocker = c;
      }
    }

    e.x = THREE.MathUtils.clamp(nx, a.minX + e.radius, a.maxX - e.radius);
    e.z = THREE.MathUtils.clamp(nz, a.minZ + e.radius, a.maxZ - e.radius);

    if (hitBlocker && e.avoidTimer <= 0.15) {
      e.avoidDir = this.chooseFlankDirection(e, hitBlocker);
      e.avoidTimer = 0.95;
      e.strafeDir = e.avoidDir;
    }
  }

  private fireEnemyBolt(
    e: ActiveEnemy,
    tx: number,
    ty: number,
    tz: number,
    speed: number,
    damage: number,
    relayDamage: number,
    isScout: boolean,
  ): void {
    const sy = isScout ? e.y : 1.05;
    _vecA.set(tx - e.x, ty - sy, tz - e.z).normalize();
    // Slight intentional spread so dodging & movement feel rewarding
    _vecA.x += (Math.random() - 0.5) * 0.05;
    _vecA.z += (Math.random() - 0.5) * 0.05;
    _vecA.normalize();

    this.spawnProjectile(
      false,
      e.x,
      sy,
      e.z,
      _vecA.x * speed,
      _vecA.y * speed,
      _vecA.z * speed,
      damage,
      relayDamage,
    );
    this.sound.playEnemyShot(isScout);
  }

  private updateBoss(dt: number): void {
    if (this.bossFlinch > 0) this.bossFlinch = Math.max(0, this.bossFlinch - dt * 3.5);

    if (this.phase !== 'BOSS') {
      // Towering silhouette idles menacingly at the far end of the boulevard from minute 1
      this.bossRig.updateAnim({
        dt,
        time: this.elapsedTotal,
        walking: false,
        coreOpen: false,
        telegraphProgress: 0,
        shockwaveProgress: 0,
        flinch: 0,
      });
      return;
    }

    const cfg = MISSION_CONFIG.enemies.boss;
    let walking = false;
    let telegraphProgress = 0;
    let shockwaveProgress = 0;

    // Face player smoothly (Boss front is +Z)
    const angleToPlayer = Math.atan2(this.playerX - this.bossX, this.playerZ - this.bossZ);
    this.bossRig.root.rotation.y = THREE.MathUtils.damp(this.bossRig.root.rotation.y, angleToPlayer, 4, dt);

    if (this.bossState === 'ADVANCING') {
      walking = true;
      const targetZ =
        this.currentLevel.biome === 'labyrinth'
          ? this.currentLevel.arena.minZ + 24
          : cfg.arenaZ;
      if (this.bossZ < targetZ) {
        this.bossZ = Math.min(targetZ, this.bossZ + cfg.moveSpeed * dt);
      } else {
        this.startBossTelegraph();
      }
    } else if (this.bossState === 'TELEGRAPH') {
      this.bossStateTimer -= dt;
      telegraphProgress = THREE.MathUtils.clamp(1 - this.bossStateTimer / cfg.telegraphDuration, 0, 1);
      if (this.bossStateTimer <= 0) {
        this.bossState = 'SHOCKWAVE';
        this.bossShockwaveTimer = 0.52;
        this.bossShockwaveDealt = false;
        this.bossRig.shockwaveRing.position.set(this.bossHazardX, 0.14, this.bossHazardZ);
        this.sound.playBossShockwave();
      }
    } else if (this.bossState === 'SHOCKWAVE') {
      this.bossShockwaveTimer -= dt;
      shockwaveProgress = THREE.MathUtils.clamp(1 - this.bossShockwaveTimer / 0.52, 0, 1);

      if (!this.bossShockwaveDealt && shockwaveProgress >= 0.22) {
        this.bossShockwaveDealt = true;
        const effectiveRadius =
          cfg.shockwaveRadius * this.currentLevel.modifiers.bossShockwaveRadiusMult;
        // Fair, clear hit check strictly inside the marked hazard circle (Relay ring does NOT block!)
        const pDist = Math.hypot(this.playerX - this.bossHazardX, this.playerZ - this.bossHazardZ);
        if (pDist <= effectiveRadius) {
          this.damagePlayer(cfg.shockwaveDamage, true);
        }
        if (this.relayState !== 'CARRIED') {
          const rDist = Math.hypot(this.relayX - this.bossHazardX, this.relayZ - this.bossHazardZ);
          if (rDist <= effectiveRadius) {
            this.damageRelay(cfg.shockwaveRelayDamage);
          }
        }
        this.spawnImpactSparks(this.bossHazardX, 0.6, this.bossHazardZ, 'coral', 16);
      }

      if (this.bossShockwaveTimer <= 0) {
        this.bossState = 'VULNERABLE';
        this.bossStateTimer = cfg.vulnerableDuration;
        this.setBanner(`${this.currentLevel.bossTheme.name} çekirdeği açıldı — şimdi ateş et!`, 3.6);
      }
    } else if (this.bossState === 'VULNERABLE') {
      this.bossStateTimer -= dt;
      if (this.bossStateTimer <= 0) {
        this.startBossTelegraph();
      }
    }

    this.bossRig.root.position.set(this.bossX, 0, this.bossZ);
    this.bossRig.updateAnim({
      dt,
      time: this.elapsedTotal,
      walking,
      coreOpen: this.bossState === 'VULNERABLE',
      telegraphProgress,
      shockwaveProgress,
      flinch: this.bossFlinch,
    });
  }

  private startBossTelegraph(): void {
    const cfg = MISSION_CONFIG.enemies.boss;
    const a = this.currentLevel.arena;
    this.bossState = 'TELEGRAPH';
    this.bossStateTimer = cfg.telegraphDuration;
    this.bossHazardX = THREE.MathUtils.clamp(this.playerX, a.minX + 6, a.maxX - 6);
    this.bossHazardZ = THREE.MathUtils.clamp(this.playerZ, a.minZ + 8, a.maxZ - 8);
    this.bossRig.hazardGroup.position.set(this.bossHazardX, 0, this.bossHazardZ);
    this.sound.playBossTelegraph();
    this.setBanner('Geniş enerji darbesi hazırlanıyor — işaretli alandan çık!', 2.2);
  }

  private onBossDefeated(): void {
    this.bossState = 'DEFEATED';
    this.completedWaves = 10;
    this.enemiesDefeated += 1;
    this.bossRig.root.visible = false;
    this.bossRig.hazardGroup.visible = false;
    this.bossRig.shockwaveRing.visible = false;
    this.spawnImpactSparks(this.bossX, 3.8, this.bossZ, 'gold', 28);
    this.spawnImpactSparks(this.bossX, 2.2, this.bossZ, 'coral', 20);
    this.sound.stopAllLoops();
    this.sound.playEnemyDestroyed(true);
    this.sound.playOutcome(true);

    this.phase = 'VICTORY';
    clearSavedSession();
    this.callbacks.onSavedSessionCleared?.();
    const diffMult = this.difficultyScaling.difficultyMult;
    this.callbacks.onGameEvent?.({ type: 'kill', difficultyMult: diffMult });
    this.callbacks.onGameEvent?.({ type: 'boss_defeat', difficultyMult: diffMult });
    this.callbacks.onGameEvent?.({
      type: 'level_complete',
      levelId: this.currentLevel.id,
      flawless: !this.tookHealthDamage,
      difficultyMult: diffMult,
    });
    this.clearAllInputs();
    if (document.pointerLockElement === this.renderer?.domElement) {
      try {
        document.exitPointerLock?.();
      } catch {
        // ignore
      }
    }
    this.emitHud();
  }

  private buildStageSpawns(stageNum: number): EnemySpawnSpec[] {
    const a = this.currentLevel.arena;
    const laneHalfW = Math.min(Math.abs(a.minX), Math.abs(a.maxX)) - 2.0;
    const farZ = a.minZ + 3.5;
    const midFarZ = Math.max(farZ + 4, this.currentLevel.sockets.B.z - 15);
    const biome = this.currentLevel.biome;

    // Escalate enemy count smoothly from 5 (Kısım 3) up to 8 (Kısım 10)
    const totalCount = Math.min(8, 4 + Math.floor((stageNum - 1) / 2));
    const aerialBiome = biome === 'skybridge' || biome === 'orbital' || biome === 'arctic';
    const groundBiome = biome === 'metro' || biome === 'canyon' || biome === 'foundry';

    const specs: EnemySpawnSpec[] = [];
    for (let i = 0; i < totalCount; i++) {
      let type: 'walker' | 'scout';
      if (aerialBiome) {
        type = i % 2 === 0 ? 'scout' : 'walker';
      } else if (groundBiome) {
        type = i % 3 === 2 ? 'scout' : 'walker';
      } else {
        type = i % 3 === 1 ? 'scout' : 'walker';
      }

      // Spread cleanly across left, center, and right forward lanes
      const frac = totalCount > 1 ? i / (totalCount - 1) : 0.5;
      const spreadX = (frac * 2 - 1) * laneHalfW;
      const jitterX = (((stageNum * 7 + i * 13) % 5) - 2) * 0.55;
      const x = THREE.MathUtils.clamp(spreadX + jitterX, -laneHalfW, laneHalfW);
      const z = i % 2 === 0 ? farZ + (i % 3) * 1.8 : midFarZ - (i % 3) * 1.6;
      const delay = 0.4 + Math.floor(i / 2) * 1.25;

      specs.push({ type, x, z, delay });
    }
    return specs;
  }

  private startCombatStage(stageNum: number): void {
    this.phase = 'STAGE_COMBAT';
    this.currentStage = stageNum;
    this.queueSpawns(this.buildStageSpawns(stageNum));
    this.sound.playRelayAction('charged');
    this.setBanner(
      stageNum === 10
        ? 'Kısım 10/10: Son öncü birlik! Temizle ve Boss savaşına geç.'
        : `Kısım ${stageNum}/10 başlıyor! B hattını savun ve makineleri temizle.`,
      3.6,
    );
    this.emitHud();
  }

  private launchBossPhase(): void {
    this.phase = 'BOSS';
    this.bossState = 'ADVANCING';
    this.sound.playBossTelegraph();
    this.setBanner(
      `Boss Savaşı: ${this.currentLevel.bossTheme.name} arenaya giriyor! Darbeden sıyrıl, çekirdeği vur.`,
      4.8,
    );
    this.emitHud();
  }

  private spawnFieldStations(): void {
    // Replace any uncollected older stations with fresh ones
    for (const st of this.fieldStations) {
      this.scene.remove(st.visual.group);
    }
    this.fieldStations = [];

    const bz = this.currentLevel.sockets.B.z;
    const laneHalfW = Math.min(Math.abs(this.currentLevel.arena.minX), Math.abs(this.currentLevel.arena.maxX)) - 2.4;
    const offsetX = Math.min(4.4, Math.max(2.6, laneHalfW * 0.52));
    const stationZ = THREE.MathUtils.clamp(bz - 3.8, this.currentLevel.arena.minZ + 6, this.currentLevel.arena.maxZ - 4);

    const healPos = this.findClearSpawnPoint(-offsetX, stationZ, 1.35);
    const powerPos = this.findClearSpawnPoint(offsetX, stationZ, 1.35);

    const healVisual = createFieldStationVisual('heal', this.track);
    healVisual.group.position.set(healPos.x, 0, healPos.z);
    this.scene.add(healVisual.group);
    this.fieldStations.push({ kind: 'heal', x: healPos.x, z: healPos.z, visual: healVisual });

    const powerVisual = createFieldStationVisual('power', this.track);
    powerVisual.group.position.set(powerPos.x, 0, powerPos.z);
    this.scene.add(powerVisual.group);
    this.fieldStations.push({ kind: 'power', x: powerPos.x, z: powerPos.z, visual: powerVisual });
  }

  private updateFieldStations(dt: number): void {
    for (let i = this.fieldStations.length - 1; i >= 0; i--) {
      const st = this.fieldStations[i];
      const phase = this.elapsedTotal * 2.8 + i * 1.7;
      st.visual.orbGroup.rotation.y += dt * 1.9;
      st.visual.orbGroup.position.y = 1.45 + Math.sin(phase) * 0.2;
      const ringScale = 1 + Math.sin(phase * 1.4) * 0.08;
      st.visual.ringMesh.scale.set(ringScale, ringScale, 1);
      st.visual.beaconMat.opacity = 0.18 + Math.sin(phase * 1.2) * 0.07;

      const dist = Math.hypot(this.playerX - st.x, this.playerZ - st.z);
      if (dist <= 2.25) {
        if (st.kind === 'heal') {
          this.playerHp = Math.min(this.getPlayerMaxHp(), this.playerHp + 65);
          this.relayHp = Math.min(MISSION_CONFIG.relay.maxHp, this.relayHp + 65);
          this.playerShield = this.getPlayerMaxShield();
          this.shieldBroken = false;
          this.sound.playPickup();
          this.spawnImpactSparks(st.x, 1.2, st.z, 'shield', 16);
          this.setBanner('İyileştirme Noktası: +65 Can, +65 Röle Onarımı ve Tam Enerji Kalkanı!', 3.4);
        } else {
          this.powerLevel += 1;
          const pct = Math.round((this.powerLevel - 1) * 22);
          this.sound.playRelayAction('charged');
          this.spawnImpactSparks(st.x, 1.2, st.z, 'gold', 18);
          this.setBanner(`Güç Yükseltme Noktası: Silah Seviye ${this.powerLevel} (+%${pct} Hasar & Atış Hızı)!`, 3.4);
        }
        this.callbacks.onGameEvent?.({ type: 'station_collect' });
        this.scene.remove(st.visual.group);
        this.fieldStations.splice(i, 1);
        this.emitHud();
      }
    }
  }

  private evaluateMissionTransitions(): void {
    if (this.pendingNextStage !== null) return;
    const noActiveWaveEnemies = this.enemies.length === 0 && this.pendingSpawns.length === 0;

    if (this.phase === 'WAVE1_DEFEND_A') {
      // Kısım 1: Unlock transport to B once Stage 1 enemies are cleared AND Relay A charge reaches 100%!
      if (noActiveWaveEnemies && this.relayCharge >= 100) {
        this.completedWaves = 1;
        this.currentStage = 2;
        this.phase = 'TRANSPORT_TO_B';
        this.queueSpawns(this.currentLevel.waves.wave2Transit);
        this.sound.playRelayAction('charged');
        this.setBanner('Kısım 1/10 tamamlandı! Röleyi (E) al ve ilerideki B yuvasına taşı.', 4.4);
        this.emitHud();
      }
    } else if (this.phase === 'WAVE2_DEFEND_B') {
      // Kısım 2: Once Relay is installed at B and Stage 2 enemies are cleared -> advance to Kısım 3
      if (this.relayState === 'DEPLOYED_B' && noActiveWaveEnemies) {
        this.completedWaves = 2;
        this.pendingNextStage = 3;
        this.stageIntermissionTimer = 1.6;
        this.setBanner('Kısım 2/10 tamamlandı! Kısım 3 hazırlanıyor...', 1.8);
        this.emitHud();
      }
    } else if (this.phase === 'STAGE_COMBAT') {
      if (noActiveWaveEnemies) {
        const cleared = this.currentStage;
        this.completedWaves = cleared;

        if (cleared >= 10) {
          this.pendingNextStage = 'BOSS';
          this.stageIntermissionTimer = 2.4;
          this.callbacks.onGameEvent?.({
            type: 'stage_clear',
            stage: cleared,
            difficultyMult: this.difficultyScaling.difficultyMult,
          });
          this.setBanner('10 Kısım tamamlandı! Ana Boss arenaya yaklaşıyor...', 2.6);
          this.emitHud();
        } else if (cleared % 3 === 0) {
          // Every 3 stages (after Kısım 3, 6, 9): spawn Healing & Power-Up Stations + PUBG Airdrop Supply Crate!
          this.spawnFieldStations();
          this.spawnAirdropSupplyCrate();
          this.pendingNextStage = cleared + 1;
          this.stageIntermissionTimer = 4.6;
          this.sound.playPickup();
          this.callbacks.onGameEvent?.({
            type: 'stage_clear',
            stage: cleared,
            difficultyMult: this.difficultyScaling.difficultyMult,
          });
          this.setBanner(
            `Kısım ${cleared}/10 tamamlandı! İyileştirme, Güç Noktası ve İkmal Sandığı (Sv.${cleared >= 6 ? 3 : 2}) indirildi!`,
            4.6,
          );
          this.emitHud();
        } else {
          this.pendingNextStage = cleared + 1;
          this.stageIntermissionTimer = 1.6;
          this.callbacks.onGameEvent?.({
            type: 'stage_clear',
            stage: cleared,
            difficultyMult: this.difficultyScaling.difficultyMult,
          });
          this.setBanner(`Kısım ${cleared}/10 tamamlandı! Kısım ${cleared + 1} yaklaşıyor...`, 1.8);
          this.emitHud();
        }
      }
    }
  }

  // ---- Pickups, Particles & Socket Visuals ----

  private updatePickups(dt: number): void {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.life -= dt;
      pk.mesh.rotation.y += dt * 2.1;
      pk.mesh.position.y = Math.sin(this.elapsedTotal * 3.4 + i) * 0.1;

      const dist = Math.hypot(this.playerX - pk.x, this.playerZ - pk.z);
      if (dist <= MISSION_CONFIG.pickups.pickupRadius) {
        if (pk.kind === 'health') {
          this.playerHp = Math.min(
            this.getPlayerMaxHp(),
            this.playerHp + MISSION_CONFIG.pickups.playerHealAmount,
          );
          this.setBanner('+35 Görevli Canı yenilendi', 1.8);
        } else {
          this.relayHp = Math.min(
            MISSION_CONFIG.relay.maxHp,
            this.relayHp + MISSION_CONFIG.pickups.relayRepairAmount,
          );
          this.setBanner('+42 Röle Bütünlüğü onarıldı', 1.8);
        }
        this.sound.playPickup();
        this.scene.remove(pk.mesh);
        this.pickups.splice(i, 1);
      } else if (pk.life <= 0) {
        this.scene.remove(pk.mesh);
        this.pickups.splice(i, 1);
      }
    }
  }

  private spawnImpactSparks(
    x: number,
    y: number,
    z: number,
    color: 'blue' | 'coral' | 'gold' | 'custom' | 'shield',
    count: number,
  ): void {
    const cap = MISSION_CONFIG.quality[this.quality].maxParticles;
    const mat =
      color === 'custom'
        ? this.sparkCustomMat
        : color === 'shield'
          ? this.sparkShieldMat
          : color === 'gold'
            ? this.sparkGoldMat
            : color === 'coral'
              ? this.sparkCoralMat
              : this.sparkBlueMat;

    for (let i = 0; i < count; i++) {
      if (this.particles.length >= cap) break;
      const m = new THREE.Mesh(this.sparkGeo, mat);
      m.position.set(x, y, z);
      const startScale = 0.6 + Math.random() * 0.8;
      m.scale.setScalar(startScale);
      this.scene.add(m);

      this.particles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 9,
        vy: 1.5 + Math.random() * 5.5,
        vz: (Math.random() - 0.5) * 9,
        life: 0.25 + Math.random() * 0.25,
        maxLife: 0.45,
        startScale,
      });
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.scene.remove(pt.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      pt.vy -= 14 * dt;
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y = Math.max(0.05, pt.mesh.position.y + pt.vy * dt);
      pt.mesh.position.z += pt.vz * dt;
      pt.mesh.rotation.x += dt * 8;
      pt.mesh.rotation.y += dt * 6;
      const ratio = pt.life / pt.maxLife;
      pt.mesh.scale.setScalar(Math.max(0.05, pt.startScale * ratio));
    }
  }

  private updateSocketVisuals(): void {
    const bTargetActive = this.phase === 'TRANSPORT_TO_B';
    this.envBuild.socketA.beaconMat.opacity =
      this.phase === 'WAVE1_DEFEND_A' ? 0.16 : 0.05;
    this.envBuild.socketB.beaconMat.opacity = bTargetActive
      ? 0.26 + Math.sin(this.elapsedTotal * 4.5) * 0.08
      : this.phase === 'WAVE2_DEFEND_B' || this.phase === 'STAGE_COMBAT'
        ? 0.14
        : 0.09;
    this.envBuild.socketB.ringMat.emissiveIntensity = bTargetActive ? 2.1 : 1.0;
  }

  private isPlayerInsideRelayRing(): boolean {
    if (this.relayState !== 'DEPLOYED_A' && this.relayState !== 'DEPLOYED_B') return false;
    const dist = Math.hypot(this.playerX - this.relayX, this.playerZ - this.relayZ);
    return dist <= MISSION_CONFIG.relay.ringRadius;
  }

  // ---- HUD Snapshot Construction ----

  private buildHudSnapshot(): HudSnapshot {
    const inRing = this.isPlayerInsideRelayRing();
    const isCarrying = this.relayState === 'CARRIED';
    const distToRelay = Math.hypot(this.playerX - this.relayX, this.playerZ - this.relayZ);
    const distToB = Math.hypot(
      this.playerX - this.currentLevel.sockets.B.x,
      this.playerZ - this.currentLevel.sockets.B.z,
    );

    let relayPrompt: RelayPromptAction = 'NONE';
    let relayPromptHint = '';

    if (this.isPlayingPhase()) {
      if (isCarrying) {
        if (this.phase === 'TRANSPORT_TO_B' && distToB <= MISSION_CONFIG.relay.installBRadius) {
          relayPrompt = 'INSTALL_B';
          relayPromptHint = 'B Yuvasına Kur';
        } else {
          relayPrompt = 'DROP';
          relayPromptHint = 'Röleyi Bırak ve Savun';
        }
      } else if (this.phase === 'TRANSPORT_TO_B' && distToRelay <= MISSION_CONFIG.relay.interactRadius) {
        relayPrompt = 'PICKUP';
        relayPromptHint = 'Röleyi Al';
      }
    }

    let waveNumber = this.currentStage;
    let objectiveTitle = 'Kısım 1 · Hattı Kur';
    let objectiveDetail = 'A yuvası halkasında röleyi %100 şarj et ve makineleri durdur.';

    if (this.phase === 'WAVE1_DEFEND_A') {
      waveNumber = 1;
      objectiveTitle = 'Kısım 1 · Hattı Kur';
      if (this.relayCharge < 100 && this.enemies.length === 0 && this.pendingSpawns.length === 0) {
        objectiveDetail = 'Mavi A halkasının içinde kalarak röle şarjını tamamla.';
      } else if (this.relayCharge >= 100) {
        objectiveDetail = 'Röle hazır! Kalan makineleri temizle.';
      } else {
        objectiveDetail = 'A halkasında şarjı doldur, dışarı çıkıp makineleri temizle.';
      }
    } else if (this.phase === 'TRANSPORT_TO_B') {
      waveNumber = 2;
      objectiveTitle = 'Kısım 2 · Röleyi B Yuvasına Taşı';
      objectiveDetail = isCarrying
        ? 'Taşırken ateş kapalı. Siper hattını kullanarak ilerideki B yuvasına ulaş.'
        : 'Röleyi al (E) ve ilerideki B yuvasına götür.';
    } else if (this.phase === 'WAVE2_DEFEND_B') {
      waveNumber = 2;
      objectiveTitle = 'Kısım 2 · B Hattını Sabitle';
      objectiveDetail = 'Röle B aktif. Makineleri temizleyerek ilerlemeye devam et.';
    } else if (this.phase === 'STAGE_COMBAT') {
      waveNumber = this.currentStage;
      objectiveTitle = `Kısım ${this.currentStage}/10 · Hattı Savun`;
      objectiveDetail =
        this.fieldStations.length > 0
          ? 'Sahadaki yeşil (Can) ve altın (Güç) noktalarının üzerinden geçip güçlen!'
          : this.currentStage === 10
            ? 'Son öncü dalgayı temizle — ardından Ana Boss arenaya girecek.'
            : 'B yuvasını koru ve gelen tüm makineleri etkisiz hale getir.';
    } else if (this.phase === 'BOSS') {
      waveNumber = 10;
      objectiveTitle = 'Final · Boss Savaşı';
      objectiveDetail =
        this.bossState === 'VULNERABLE'
          ? `${this.currentLevel.bossTheme.name} çekirdeği açık! Göğüs çekirdeğine yoğun ateş et.`
          : this.bossState === 'TELEGRAPH'
            ? 'Geniş enerji darbesi geliyor — yerdeki kırmızı halkadan çık!'
            : `${this.currentLevel.bossTheme.name} darbesinden sıyrıl, açılan çekirdeği vur.`;
    }

    const effectiveDashCd =
      MISSION_CONFIG.player.dashCooldown *
      this.currentLevel.modifiers.dashCooldownMult *
      this.perks.dashCooldownMult *
      this.upgradeBonuses.dashCooldownMult;
    const bossMaxHp = Math.round(
      MISSION_CONFIG.enemies.boss.maxHp *
        this.currentLevel.modifiers.bossHpMult *
        this.difficultyScaling.bossHpMult,
    );
    const maxHp = this.getPlayerMaxHp();
    const maxShield = this.getPlayerMaxShield();

    // Nearby ground loot sorted by proximity for PUBG [F] prompt & Inventory left column
    const nearbyLoot: GroundLootPreview[] = [];
    for (const gl of this.groundLoot) {
      const dist = Math.hypot(this.playerX - gl.x, this.playerZ - gl.z);
      if (dist <= 4.2) {
        nearbyLoot.push({
          id: gl.id,
          item: gl.item,
          distance: Number(dist.toFixed(1)),
          isAirdrop: gl.isAirdrop,
        });
      }
    }
    nearbyLoot.sort((a, b) => a.distance - b.distance);
    const nearestLoot = nearbyLoot.length > 0 && nearbyLoot[0].distance <= 3.2 ? nearbyLoot[0] : null;

    const inventory: InventorySnapshot = {
      weapons: [
        this.weaponSlots[0] ? { ...this.weaponSlots[0] } : null,
        this.weaponSlots[1] ? { ...this.weaponSlots[1] } : null,
      ],
      activeWeaponSlot: this.activeWeaponSlot,
      reloading: this.reloadTimer > 0,
      reloadProgress:
        this.reloadDuration > 0 && this.reloadTimer > 0
          ? THREE.MathUtils.clamp(1 - this.reloadTimer / this.reloadDuration, 0, 1)
          : 0,
      helmet: this.helmet ? { ...this.helmet } : null,
      vest: this.vest ? { ...this.vest } : null,
      backpack: { ...this.backpack },
      shieldCore: { ...this.shieldCore },
      bagItems: this.bagItems.map((it) => ({ ...it })),
      usedWeight: computeUsedWeight(this.bagItems),
      maxWeight: this.getMaxBagWeight(),
      ammoCounts: computeAmmoCounts(this.bagItems),
      consumableCounts: computeConsumableCounts(this.bagItems),
      nearbyLoot,
      nearestLoot,
      activeUse: this.activeUse ? { ...this.activeUse } : null,
    };

    // Squad HUD telemetry (local player + remote squadmates)
    const squadMembers: HudSnapshot['squadMembers'] = this.multiplayerActive
      ? [
          {
            uid: this.localUid || 'local',
            displayName: `${this.localDisplayName} (Sen)`,
            level: this.localLevel,
            hp: Math.round(this.playerHp),
            maxHp,
            shield: Math.round(this.playerShield),
            maxShield,
            helmetTier: this.helmet?.tier ?? 0,
            vestTier: this.vest?.tier ?? 0,
            alive: this.playerHp > 0 && this.phase !== 'DEFEAT',
            x: this.playerX,
            z: this.playerZ,
            slotIndex: 0,
          },
          ...Array.from(this.remotePlayers.values()).map((ent) => ({
            uid: ent.player.uid,
            displayName: ent.player.displayName,
            level: ent.player.level,
            hp: Math.round(ent.player.hp),
            maxHp: ent.player.maxHp,
            shield: Math.round(ent.player.shield),
            maxShield: ent.player.maxShield,
            helmetTier: ent.player.helmetTier,
            vestTier: ent.player.vestTier,
            alive: ent.player.alive,
            x: ent.x,
            z: ent.z,
            slotIndex: ent.player.slotIndex,
          })),
        ]
      : [];

    const arena = this.currentLevel.arena;
    const minimap: HudSnapshot['minimap'] = {
      minX: arena.minX,
      maxX: arena.maxX,
      minZ: arena.minZ,
      maxZ: arena.maxZ,
      playerX: this.playerX,
      playerZ: this.playerZ,
      playerYaw: this.playerYaw,
      relayX: this.relayX,
      relayZ: this.relayZ,
      socketAX: this.currentLevel.sockets.A.x,
      socketAZ: this.currentLevel.sockets.A.z,
      socketBX: this.currentLevel.sockets.B.x,
      socketBZ: this.currentLevel.sockets.B.z,
      enemies: [
        ...this.enemies.map((e) => ({ x: e.x, z: e.z })),
        ...(this.phase === 'BOSS' && this.bossState !== 'DEFEATED'
          ? [{ x: this.bossX, z: this.bossZ, isBoss: true }]
          : []),
      ],
      lootSpots: this.groundLoot
        .filter((g) => g.isAirdrop || g.item.tier >= 2)
        .map((g) => ({ x: g.x, z: g.z, tier: g.isAirdrop ? 3 : g.item.tier })),
      stations: this.fieldStations.map((st) => ({ x: st.x, z: st.z, kind: st.kind })),
      walls: this.currentLevel.colliders.map((c) => ({
        minX: c.minX,
        maxX: c.maxX,
        minZ: c.minZ,
        maxZ: c.maxZ,
      })),
    };

    return {
      levelId: this.currentLevel.id,
      levelIndex: this.currentLevel.index,
      totalLevels: LEVELS.length,
      levelName: this.currentLevel.name,
      levelSubtitle: this.currentLevel.subtitle,
      levelModifier: this.currentLevel.modifierLabel,
      phase: this.phase,
      defeatReason: this.defeatReason,
      paused: this.paused,
      inventoryOpen: this.inventoryOpen,
      waveNumber,
      totalWaves: 10,
      powerLevel: this.powerLevel,
      activeStationsCount: this.fieldStations.length,
      objectiveTitle,
      objectiveDetail,
      statusBanner: this.statusBanner,
      playerHp: Math.round(this.playerHp),
      playerMaxHp: maxHp,
      playerEnergy: Math.round(this.playerEnergy),
      energySpeedBoost: this.playerEnergy >= 60,
      playerShield: Math.round(this.playerShield),
      playerMaxShield: maxShield,
      shieldActive: this.shieldActive,
      shieldRecharging:
        !this.shieldActive &&
        this.shieldRegenDelayTimer <= 0 &&
        this.playerShield < maxShield,
      shieldBroken: this.shieldBroken,
      shieldFlash: this.shieldHitFlash,
      loadout: this.loadout,
      inventory,
      relayHp: this.relayHp,
      relayMaxHp: MISSION_CONFIG.relay.maxHp,
      relayCharge: Math.round(this.relayCharge),
      relayState: this.relayState,
      inRelayRing: inRing,
      relayPrompt,
      relayPromptHint,
      dashCooldownRatio:
        this.dashCooldown > 0
          ? THREE.MathUtils.clamp(this.dashCooldown / effectiveDashCd, 0, 1)
          : 0,
      canFire: !isCarrying,
      canDash: !isCarrying && this.dashCooldown <= 0,
      canShield:
        !isCarrying &&
        (this.shieldActive ||
          (!this.shieldBroken && this.playerShield >= MISSION_CONFIG.player.shieldMinActivate)),
      enemiesRemaining:
        this.enemies.length +
        this.pendingSpawns.length +
        (this.phase === 'BOSS' && this.bossState !== 'DEFEATED' ? 1 : 0),
      enemiesDefeated: this.enemiesDefeated,
      completedWaves: this.completedWaves,
      bossActive: this.phase === 'BOSS' && this.bossState !== 'DEFEATED',
      bossName: this.currentLevel.bossTheme.name,
      bossHp: this.bossHp,
      bossMaxHp,
      bossState: this.bossState,
      bossCoreOpen: this.bossState === 'VULNERABLE',
      hitMarkerTimer: this.hitMarkerTimer,
      hitMarkerCrit: this.hitMarkerCrit,
      damageFlash: this.damageFlash,
      pointerLocked: this.pointerLocked,
      isTouchDevice: this.isTouchDevice,
      quality: this.quality,
      muted: this.sound.isMuted(),
      elapsedSeconds: Math.floor(this.missionTime),
      multiplayerActive: this.multiplayerActive,
      roomCode: this.roomCode,
      squadCount: this.difficultyScaling.playerCount,
      difficultyMult: this.difficultyScaling.difficultyMult,
      difficultyLabel: this.difficultyScaling.label,
      squadMembers,
      minimap,
    };
  }

  private emitHud(): void {
    this.callbacks.onHudUpdate(this.buildHudSnapshot());
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    this.disconnectMultiplayerRoom();

    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('mouseup', this.onMouseUpBound);
    window.removeEventListener('mousemove', this.onMouseMoveBound);
    window.removeEventListener('wheel', this.onWheelBound);
    document.removeEventListener('pointerlockchange', this.onPointerLockChangeBound);

    if (this.renderer) {
      const dom = this.renderer.domElement;
      dom.removeEventListener('mousedown', this.onMouseDownBound);
      dom.removeEventListener('contextmenu', this.onContextMenuBound);
      dom.removeEventListener('webglcontextlost', this.onContextLostBound);
      dom.removeEventListener('webglcontextrestored', this.onContextRestoredBound);
    }

    this.clearDynamicEntities();
    if (this.envBuild) {
      this.envBuild.disposables.forEach((d) => d.dispose());
    }
    this.trackedDisposables.forEach((d) => d.dispose());
    this.trackedDisposables = [];

    this.sound.dispose();

    if (this.renderer) {
      this.renderer.dispose();
    }
  }
}
