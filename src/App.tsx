import { useCallback, useEffect, useRef, useState } from 'react';
import { type User, onAuthStateChanged } from 'firebase/auth';
import { Trophy } from 'lucide-react';
import { GameHUD } from './components/GameHUD';
import { InventoryModal } from './components/InventoryModal';
import { Overlays } from './components/Overlays';
import { TouchControls } from './components/TouchControls';
import {
  type AchievementStore,
  type SavedSessionSnapshot,
  clearSavedSession,
  computeAchievementPerks,
  evaluateAchievements,
  loadAchievementStore,
  loadSavedSession,
  saveAchievementStore,
} from './game/achievements';
import { MISSION_CONFIG } from './game/config';
import { type WeaponLoadout, loadSavedLoadout } from './game/customization';
import { type GameAchievementEvent, Sector07Engine } from './game/engine';
import { auth, testConnection } from './game/firebase';
import {
  type ConsumableKind,
  computeAmmoCounts,
  computeConsumableCounts,
  computeUsedWeight,
  createInitialInventoryState,
} from './game/inventory';
import { LEVELS } from './game/levels';
import {
  type CoopRoomData,
  type PlayerProfileData,
  type UpgradeKey,
  applyXpAndCredits,
  computeUpgradeBonuses,
  finishCoopRoomMatch,
  getUpgradeCreditCost,
  loadOrCreatePlayerProfile,
  savePlayerProfileToCloud,
  signInWithGoogleAccount,
  signOutGoogleAccount,
} from './game/progression';
import type { HudSnapshot, QualityLevel } from './game/types';

interface ToastData {
  badge: string;
  title: string;
  detail: string;
}

const STORAGE_KEY = 'sonhat_completed_levels_v1';
const FIRST_LEVEL = LEVELS[0];
const INIT_INV = createInitialInventoryState();

const INITIAL_HUD: HudSnapshot = {
  levelId: FIRST_LEVEL.id,
  levelIndex: FIRST_LEVEL.index,
  totalLevels: LEVELS.length,
  levelName: FIRST_LEVEL.name,
  levelSubtitle: FIRST_LEVEL.subtitle,
  levelModifier: FIRST_LEVEL.modifierLabel,
  phase: 'READY',
  defeatReason: 'NONE',
  paused: false,
  inventoryOpen: false,
  waveNumber: 1,
  totalWaves: 10,
  powerLevel: 1,
  activeStationsCount: 0,
  objectiveTitle: 'Kısım 1 · Hattı Kur',
  objectiveDetail: 'A yuvası halkasında röleyi %100 şarj et ve makineleri durdur.',
  statusBanner: '',
  playerHp: MISSION_CONFIG.player.maxHp,
  playerMaxHp: MISSION_CONFIG.player.maxHp,
  playerEnergy: 20,
  energySpeedBoost: false,
  playerShield: MISSION_CONFIG.player.maxShield,
  playerMaxShield: MISSION_CONFIG.player.maxShield,
  shieldActive: false,
  shieldRecharging: false,
  shieldBroken: false,
  shieldFlash: 0,
  loadout: loadSavedLoadout(),
  inventory: {
    weapons: INIT_INV.weapons,
    activeWeaponSlot: INIT_INV.activeWeaponSlot,
    reloading: false,
    reloadProgress: 0,
    helmet: INIT_INV.helmet,
    vest: INIT_INV.vest,
    backpack: INIT_INV.backpack,
    shieldCore: INIT_INV.shieldCore,
    bagItems: INIT_INV.bagItems,
    usedWeight: computeUsedWeight(INIT_INV.bagItems),
    maxWeight: INIT_INV.backpack.maxWeight,
    ammoCounts: computeAmmoCounts(INIT_INV.bagItems),
    consumableCounts: computeConsumableCounts(INIT_INV.bagItems),
    nearbyLoot: [],
    nearestLoot: null,
    activeUse: null,
  },
  relayHp: MISSION_CONFIG.relay.maxHp,
  relayMaxHp: MISSION_CONFIG.relay.maxHp,
  relayCharge: 0,
  relayState: 'DEPLOYED_A',
  inRelayRing: true,
  relayPrompt: 'NONE',
  relayPromptHint: '',
  dashCooldownRatio: 0,
  canFire: true,
  canDash: true,
  canShield: true,
  enemiesRemaining: 0,
  enemiesDefeated: 0,
  completedWaves: 0,
  bossActive: false,
  bossName: FIRST_LEVEL.bossTheme.name,
  bossHp: MISSION_CONFIG.enemies.boss.maxHp,
  bossMaxHp: MISSION_CONFIG.enemies.boss.maxHp,
  bossState: 'IDLE_HORIZON',
  bossCoreOpen: false,
  hitMarkerTimer: 0,
  hitMarkerCrit: false,
  damageFlash: 0,
  pointerLocked: false,
  isTouchDevice: false,
  quality: 'high',
  muted: false,
  elapsedSeconds: 0,
  multiplayerActive: false,
  roomCode: '',
  squadCount: 1,
  difficultyMult: 1.0,
  difficultyLabel: 'Tek Kişilik (1.0x)',
  squadMembers: [],
  minimap: {
    minX: FIRST_LEVEL.arena.minX,
    maxX: FIRST_LEVEL.arena.maxX,
    minZ: FIRST_LEVEL.arena.minZ,
    maxZ: FIRST_LEVEL.arena.maxZ,
    playerX: FIRST_LEVEL.playerStart.x,
    playerZ: FIRST_LEVEL.playerStart.z,
    playerYaw: 0,
    relayX: FIRST_LEVEL.sockets.A.x,
    relayZ: FIRST_LEVEL.sockets.A.z,
    socketAX: FIRST_LEVEL.sockets.A.x,
    socketAZ: FIRST_LEVEL.sockets.A.z,
    socketBX: FIRST_LEVEL.sockets.B.x,
    socketBZ: FIRST_LEVEL.sockets.B.z,
    enemies: [],
    lootSpots: [],
    stations: [],
    walls: FIRST_LEVEL.colliders.map((c) => ({
      minX: c.minX,
      maxX: c.maxX,
      minZ: c.minZ,
      maxZ: c.maxZ,
    })),
  },
};

function loadCompletedLevels(): string[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<Sector07Engine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [completedLevels, setCompletedLevels] = useState<string[]>(() => loadCompletedLevels());
  const [achievementStore, setAchievementStore] = useState<AchievementStore>(() =>
    loadAchievementStore(),
  );
  const [savedSession, setSavedSession] = useState<SavedSessionSnapshot | null>(() =>
    loadSavedSession(),
  );
  const [exitPromptMode, setExitPromptMode] = useState(false);
  const [toast, setToast] = useState<ToastData | null>(null);

  // Google Auth + Cloud Profile + 4-Player Co-op Room State
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<PlayerProfileData | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [cloudSaving, setCloudSaving] = useState(false);
  const [lastSavedText, setLastSavedText] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [activeRoom, setActiveRoom] = useState<CoopRoomData | null>(null);

  const profileRef = useRef<PlayerProfileData | null>(null);
  profileRef.current = profile;

  const activeRoomRef = useRef<CoopRoomData | null>(null);
  activeRoomRef.current = activeRoom;

  const cloudSaveTimerRef = useRef<number | null>(null);
  const toastQueueRef = useRef<ToastData[]>([]);
  const toastTimerRef = useRef<number | null>(null);

  const flushToastQueue = useCallback(() => {
    if (toastTimerRef.current !== null) return;
    const next = toastQueueRef.current.shift();
    if (!next) {
      setToast(null);
      return;
    }
    setToast(next);
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null;
      flushToastQueue();
    }, 4200);
  }, []);

  const pushToast = useCallback(
    (item: ToastData) => {
      toastQueueRef.current.push(item);
      flushToastQueue();
    },
    [flushToastQueue],
  );

  const scheduleCloudSave = useCallback((nextProfile: PlayerProfileData, immediate = false) => {
    if (cloudSaveTimerRef.current !== null) {
      clearTimeout(cloudSaveTimerRef.current);
      cloudSaveTimerRef.current = null;
    }

    const runSave = async () => {
      const latest = profileRef.current || nextProfile;
      const syncedInv = engineRef.current?.exportInventoryState() || latest.savedInventory;
      const toPersist: PlayerProfileData = {
        ...latest,
        savedInventory: syncedInv,
      };
      setCloudSaving(true);
      try {
        await savePlayerProfileToCloud(toPersist);
        const now = new Date();
        const hh = String(now.getHours()).padStart(2, '0');
        const mm = String(now.getMinutes()).padStart(2, '0');
        setLastSavedText(`Son senkronizasyon ${hh}:${mm}`);
      } catch {
        // Error surfaced by handleFirestoreError or ignored on transient offline state
      } finally {
        setCloudSaving(false);
      }
    };

    if (immediate) {
      void runSave();
    } else {
      cloudSaveTimerRef.current = window.setTimeout(() => {
        cloudSaveTimerRef.current = null;
        void runSave();
      }, 1500);
    }
  }, []);

  // Test Firestore connectivity once & listen for Google Auth state
  useEffect(() => {
    void testConnection();

    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthError(null);
      if (!firebaseUser) {
        setProfile(null);
        setActiveRoom(null);
        setLastSavedText(null);
        setAuthLoading(false);
        engineRef.current?.disconnectMultiplayerRoom();
        return;
      }

      setAuthLoading(true);
      try {
        const loaded = await loadOrCreatePlayerProfile(firebaseUser);
        setProfile(loaded);

        // Merge cloud achievements and completed levels with local cache
        setCompletedLevels((prev) => {
          const merged = Array.from(new Set([...prev, ...loaded.completedLevels]));
          try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
          } catch {
            // ignore
          }
          return merged;
        });

        setAchievementStore((prev) => {
          const mergedUnlocked = Array.from(
            new Set([...prev.unlockedIds, ...loaded.unlockedAchievements]),
          );
          const mergedLevels = Array.from(
            new Set([...prev.stats.completedLevelIds, ...loaded.completedLevels]),
          );
          const mergedStore: AchievementStore = {
            stats: {
              totalKills: Math.max(prev.stats.totalKills, loaded.stats.totalKills),
              bossesDefeated: Math.max(prev.stats.bossesDefeated, loaded.stats.bossesDefeated),
              flawlessClears: Math.max(prev.stats.flawlessClears, loaded.stats.flawlessClears),
              totalShieldAbsorbed: Math.max(
                prev.stats.totalShieldAbsorbed,
                loaded.stats.totalShieldAbsorbed,
              ),
              totalStationsCollected: Math.max(
                prev.stats.totalStationsCollected,
                loaded.stats.totalStationsCollected,
              ),
              completedLevelIds: mergedLevels,
            },
            unlockedIds: mergedUnlocked,
          };
          saveAchievementStore(mergedStore);
          return mergedStore;
        });

        // Apply saved cloud upgrades, weapon loadout, and persisted PUBG inventory into 3D engine
        if (engineRef.current) {
          engineRef.current.setUpgradeBonuses(computeUpgradeBonuses(loaded.upgrades));
          engineRef.current.setWeaponLoadout(loaded.loadout);
          engineRef.current.applyCloudInventory(loaded.savedInventory);
        }
        setLastSavedText('Google profili yüklendi');
      } catch (err) {
        setAuthError(
          err instanceof Error ? err.message : 'Google profili yüklenemedi.',
        );
      } finally {
        setAuthLoading(false);
      }
    });

    return () => unsub();
  }, []);

  const handleGameEvent = useCallback(
    (event: GameAchievementEvent) => {
      // 1. Update local & achievement store
      if (event.type !== 'inventory_changed' && event.type !== 'stage_clear') {
        setAchievementStore((prev) => {
          const nextStats = {
            ...prev.stats,
            completedLevelIds: [...prev.stats.completedLevelIds],
          };

          if (event.type === 'kill') {
            nextStats.totalKills += 1;
          } else if (event.type === 'shield_absorb') {
            nextStats.totalShieldAbsorbed += event.amount;
          } else if (event.type === 'station_collect') {
            nextStats.totalStationsCollected += 1;
          } else if (event.type === 'boss_defeat') {
            nextStats.bossesDefeated += 1;
          } else if (event.type === 'level_complete') {
            if (event.flawless) {
              nextStats.flawlessClears += 1;
            }
            if (!nextStats.completedLevelIds.includes(event.levelId)) {
              nextStats.completedLevelIds.push(event.levelId);
            }
          }

          const { nextStore, newlyUnlocked } = evaluateAchievements({
            stats: nextStats,
            unlockedIds: prev.unlockedIds,
          });
          saveAchievementStore(nextStore);

          if (newlyUnlocked.length > 0) {
            engineRef.current?.playAchievementSound();
            for (const def of newlyUnlocked) {
              pushToast({
                badge: 'Başarım Açıldı',
                title: def.title,
                detail: `Ödül: ${def.rewardTitle}`,
              });
            }
          }
          return nextStore;
        });
      }

      // 2. Update Google Cloud Operative Progression & Inventory
      const currentProfile = profileRef.current;
      if (!currentProfile) return;

      const mult = 'difficultyMult' in event && event.difficultyMult ? event.difficultyMult : 1;
      let xpGain = 0;
      let creditGain = 0;
      const nextStats = { ...currentProfile.stats };
      const nextCompleted = [...currentProfile.completedLevels];

      if (event.type === 'kill') {
        xpGain = Math.round(18 * mult);
        creditGain = Math.round(12 * mult);
        nextStats.totalKills += 1;
      } else if (event.type === 'stage_clear') {
        xpGain = Math.round(55 * mult);
        creditGain = Math.round(40 * mult);
      } else if (event.type === 'boss_defeat') {
        xpGain = Math.round(220 * mult);
        creditGain = Math.round(180 * mult);
        nextStats.bossesDefeated += 1;
      } else if (event.type === 'level_complete') {
        xpGain = Math.round(180 * mult);
        creditGain = Math.round(150 * mult);
        nextStats.missionsCompleted += 1;
        if (event.flawless) nextStats.flawlessClears += 1;
        if (!nextCompleted.includes(event.levelId)) {
          nextCompleted.push(event.levelId);
        }
        if (activeRoomRef.current) {
          void finishCoopRoomMatch(activeRoomRef.current.id);
        }
      } else if (event.type === 'shield_absorb') {
        nextStats.totalShieldAbsorbed += Math.round(event.amount);
      } else if (event.type === 'station_collect') {
        nextStats.totalStationsCollected += 1;
      }

      const { next: xpUpdated, leveledUp } = applyXpAndCredits(
        currentProfile,
        xpGain,
        creditGain,
      );

      const exportedInv =
        engineRef.current?.exportInventoryState() || currentProfile.savedInventory;

      const updatedProfile: PlayerProfileData = {
        ...xpUpdated,
        stats: nextStats,
        completedLevels: nextCompleted,
        unlockedAchievements: loadAchievementStore().unlockedIds,
        savedInventory: exportedInv,
      };

      profileRef.current = updatedProfile;
      setProfile(updatedProfile);

      if (leveledUp) {
        engineRef.current?.playAchievementSound();
        pushToast({
          badge: 'Seviye Atlandı',
          title: `Operatif Seviye ${updatedProfile.level}`,
          detail: '+1 Yetenek Puanı ve +50 Kredi kazanıldı',
        });
      }

      const immediate = event.type === 'level_complete' || event.type === 'boss_defeat';
      scheduleCloudSave(updatedProfile, immediate);
    },
    [pushToast, scheduleCloudSave],
  );

  const handleGameEventRef = useRef(handleGameEvent);
  handleGameEventRef.current = handleGameEvent;

  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const engine = new Sector07Engine(container, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onWebGLError: (message) => setWebglError(message),
      onGameEvent: (event) => handleGameEventRef.current(event),
      onSavedSessionCleared: () => setSavedSession(null),
      onMultiplayerRoomStart: (mapId, playerCount) => {
        engine.startMultiplayerMatch(mapId, playerCount);
      },
    });
    engineRef.current = engine;
    engine.setAchievementPerks(computeAchievementPerks(loadAchievementStore().unlockedIds));

    if (profileRef.current) {
      engine.setUpgradeBonuses(computeUpgradeBonuses(profileRef.current.upgrades));
      engine.setWeaponLoadout(profileRef.current.loadout);
      engine.applyCloudInventory(profileRef.current.savedInventory);
    }

    const handleVisibility = () => {
      if (document.hidden) {
        engine.clearAllInputs();
        engine.setPaused(true);
      }
    };
    const handleBlur = () => {
      engine.clearAllInputs();
      engine.setPaused(true);
    };
    const handleTouchStart = () => {
      engine.enableTouchMode();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('touchstart', handleTouchStart, { passive: true, once: true });

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('touchstart', handleTouchStart);
      if (toastTimerRef.current !== null) {
        clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      if (cloudSaveTimerRef.current !== null) {
        clearTimeout(cloudSaveTimerRef.current);
        cloudSaveTimerRef.current = null;
      }
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setAchievementPerks(computeAchievementPerks(achievementStore.unlockedIds));
  }, [achievementStore.unlockedIds]);

  useEffect(() => {
    if (hud.phase !== 'VICTORY') return;
    setCompletedLevels((prev) => {
      if (prev.includes(hud.levelId)) return prev;
      const updated = [...prev, hud.levelId];
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // ignore
      }
      return updated;
    });
  }, [hud.phase, hud.levelId]);

  // Auth & Progression Handlers
  const handleSignInGoogle = useCallback(async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await signInWithGoogleAccount();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google girişi iptal edildi.');
      setAuthLoading(false);
    }
  }, []);

  const handleSignOutGoogle = useCallback(async () => {
    try {
      engineRef.current?.disconnectMultiplayerRoom();
      setActiveRoom(null);
      await signOutGoogleAccount();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Çıkış yapılamadı.');
    }
  }, []);

  const handleUpgradeStat = useCallback(
    (key: UpgradeKey, payment: 'skill' | 'credits') => {
      const cur = profileRef.current;
      if (!cur) return;
      const lvl = cur.upgrades[key];
      if (lvl >= 10) return;

      let nextSkill = cur.skillPoints;
      let nextCredits = cur.credits;
      if (payment === 'skill') {
        if (nextSkill <= 0) return;
        nextSkill -= 1;
      } else {
        const cost = getUpgradeCreditCost(lvl);
        if (nextCredits < cost) return;
        nextCredits -= cost;
      }

      const nextUpgrades = { ...cur.upgrades, [key]: lvl + 1 };
      const updated: PlayerProfileData = {
        ...cur,
        skillPoints: nextSkill,
        credits: nextCredits,
        upgrades: nextUpgrades,
        savedInventory: engineRef.current?.exportInventoryState() || cur.savedInventory,
      };
      profileRef.current = updated;
      setProfile(updated);
      engineRef.current?.setUpgradeBonuses(computeUpgradeBonuses(nextUpgrades));
      scheduleCloudSave(updated, true);
    },
    [scheduleCloudSave],
  );

  const handleManualCloudSave = useCallback(() => {
    const cur = profileRef.current;
    if (!cur) return;
    scheduleCloudSave(cur, true);
  }, [scheduleCloudSave]);

  // 4-Player Co-op Handlers
  const handleConnectRoomSocket = useCallback((room: CoopRoomData) => {
    const p = profileRef.current;
    if (!p || !engineRef.current) return;
    engineRef.current.connectMultiplayerRoom({
      roomId: room.id,
      roomCode: room.roomCode,
      uid: p.uid,
      displayName: p.displayName,
      level: p.level,
      mapId: room.mapId,
      isHost: room.hostUid === p.uid,
      playerCount: room.playerCount,
    });
  }, []);

  const handleLaunchCoopMatch = useCallback((room: CoopRoomData) => {
    const p = profileRef.current;
    if (!engineRef.current || !p) return;
    setExitPromptMode(false);
    // Ensure socket is connected before starting
    engineRef.current.connectMultiplayerRoom({
      roomId: room.id,
      roomCode: room.roomCode,
      uid: p.uid,
      displayName: p.displayName,
      level: p.level,
      mapId: room.mapId,
      isHost: room.hostUid === p.uid,
      playerCount: room.playerCount,
    });
    if (room.hostUid === p.uid) {
      engineRef.current.broadcastMultiplayerMatchStart(room.mapId);
    }
    engineRef.current.startMultiplayerMatch(room.mapId, room.playerCount);
  }, []);

  const handleDisconnectRoomSocket = useCallback(() => {
    engineRef.current?.disconnectMultiplayerRoom();
  }, []);

  // Gameplay & Inventory Handlers
  const handleStart = useCallback(() => {
    setExitPromptMode(false);
    engineRef.current?.setSquadDifficulty(1);
    engineRef.current?.startGame();
  }, []);

  const handleResume = useCallback(() => {
    setExitPromptMode(false);
    engineRef.current?.setPaused(false);
  }, []);

  const handlePause = useCallback(() => {
    setExitPromptMode(false);
    engineRef.current?.setPaused(true);
  }, []);

  const handleRequestMainMenu = useCallback(() => {
    setExitPromptMode(true);
    engineRef.current?.setPaused(true);
  }, []);

  const handleExitToMainMenu = useCallback(
    (saveProgress: boolean) => {
      if (profileRef.current) {
        scheduleCloudSave(profileRef.current, true);
      }
      engineRef.current?.disconnectMultiplayerRoom();
      setActiveRoom(null);
      const saved = engineRef.current?.returnToMainMenu(saveProgress) ?? null;
      setSavedSession(saved);
      setExitPromptMode(false);
    },
    [scheduleCloudSave],
  );

  const handleResumeSavedSession = useCallback(() => {
    if (!savedSession) return;
    setExitPromptMode(false);
    engineRef.current?.resumeSavedSession(savedSession);
  }, [savedSession]);

  const handleDiscardSavedSession = useCallback(() => {
    clearSavedSession();
    setSavedSession(null);
  }, []);

  const handleRestart = useCallback(() => {
    setExitPromptMode(false);
    engineRef.current?.restartGame();
  }, []);

  const handleSelectLevel = useCallback((levelId: string, autoStart = false) => {
    setExitPromptMode(false);
    engineRef.current?.selectLevel(levelId, autoStart);
  }, []);

  const handleNextLevel = useCallback(() => {
    const next = LEVELS.find((l) => l.index === hud.levelIndex + 1);
    if (next) {
      setExitPromptMode(false);
      engineRef.current?.selectLevel(next.id, true);
    }
  }, [hud.levelIndex]);

  const handleQuality = useCallback((q: QualityLevel) => {
    engineRef.current?.setQuality(q);
  }, []);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  const handleTouchMove = useCallback((x: number, y: number) => {
    engineRef.current?.setTouchMove(x, y);
  }, []);

  const handleTouchLook = useCallback((dx: number, dy: number) => {
    engineRef.current?.addTouchLook(dx, dy);
  }, []);

  const handleTouchFire = useCallback((active: boolean) => {
    engineRef.current?.setTouchFire(active);
  }, []);

  const handleDash = useCallback(() => {
    engineRef.current?.triggerDash();
  }, []);

  const handleToggleShield = useCallback(() => {
    engineRef.current?.toggleShield();
  }, []);

  const handleLoadoutChange = useCallback(
    (partial: Partial<WeaponLoadout>) => {
      engineRef.current?.setWeaponLoadout(partial);
      const cur = profileRef.current;
      if (cur) {
        const updated: PlayerProfileData = {
          ...cur,
          loadout: { ...cur.loadout, ...partial },
        };
        profileRef.current = updated;
        setProfile(updated);
        scheduleCloudSave(updated, false);
      }
    },
    [scheduleCloudSave],
  );

  const handleRelayAction = useCallback(() => {
    engineRef.current?.triggerRelayAction();
  }, []);

  const handleToggleInventory = useCallback(() => {
    engineRef.current?.toggleInventory();
  }, []);

  const handleCloseInventory = useCallback(() => {
    engineRef.current?.setInventoryOpen(false);
  }, []);

  const handlePickupNearestLoot = useCallback(() => {
    engineRef.current?.pickupNearestLoot();
  }, []);

  const handlePickupLootById = useCallback((lootId: string) => {
    engineRef.current?.pickupLootById(lootId);
  }, []);

  const handleUseInventoryItem = useCallback((itemId: string) => {
    engineRef.current?.useInventoryItem(itemId);
  }, []);

  const handleEquipInventoryItem = useCallback((itemId: string) => {
    engineRef.current?.equipInventoryItem(itemId);
  }, []);

  const handleDropInventoryItem = useCallback((itemId: string) => {
    engineRef.current?.dropInventoryItem(itemId);
  }, []);

  const handleSwitchWeaponSlot = useCallback((slot: 0 | 1) => {
    engineRef.current?.switchWeaponSlot(slot);
  }, []);

  const handleCycleWeapon = useCallback(() => {
    const next: 0 | 1 = hud.inventory.activeWeaponSlot === 0 ? 1 : 0;
    engineRef.current?.switchWeaponSlot(next);
  }, [hud.inventory.activeWeaponSlot]);

  const handleReload = useCallback(() => {
    engineRef.current?.triggerReload();
  }, []);

  const handleQuickConsumable = useCallback((kind: ConsumableKind) => {
    engineRef.current?.useQuickConsumable(kind);
  }, []);

  const isActivePlay =
    hud.phase === 'WAVE1_DEFEND_A' ||
    hud.phase === 'TRANSPORT_TO_B' ||
    hud.phase === 'WAVE2_DEFEND_B' ||
    hud.phase === 'STAGE_COMBAT' ||
    hud.phase === 'BOSS';

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#0e1521]">
      {/* Dedicated isolated WebGL canvas mount container */}
      <div
        ref={canvasMountRef}
        className="w-full h-full"
        aria-label="Son Hat: Sektör 07 3D oyun sahnesi"
      />

      {isActivePlay && !hud.paused && !webglError && (
        <GameHUD
          hud={hud}
          onPause={handlePause}
          onRequestMainMenu={handleRequestMainMenu}
          onToggleMute={handleToggleMute}
          onRelayAction={handleRelayAction}
          onToggleInventory={handleToggleInventory}
          onPickupNearestLoot={handlePickupNearestLoot}
          onSwitchWeaponSlot={handleSwitchWeaponSlot}
          onReload={handleReload}
          onQuickConsumable={handleQuickConsumable}
        />
      )}

      {isActivePlay && !hud.paused && !hud.inventoryOpen && !webglError && hud.isTouchDevice && (
        <TouchControls
          hud={hud}
          onMove={handleTouchMove}
          onLookDelta={handleTouchLook}
          onFireChange={handleTouchFire}
          onDash={handleDash}
          onToggleShield={handleToggleShield}
          onRelayAction={handleRelayAction}
          onToggleInventory={handleToggleInventory}
          onPickupLoot={handlePickupNearestLoot}
          onReload={handleReload}
          onSwitchWeapon={handleCycleWeapon}
        />
      )}

      {isActivePlay && hud.inventoryOpen && !hud.paused && !webglError && (
        <InventoryModal
          hud={hud}
          onClose={handleCloseInventory}
          onPickupLoot={handlePickupLootById}
          onUseItem={handleUseInventoryItem}
          onEquipItem={handleEquipInventoryItem}
          onDropItem={handleDropInventoryItem}
          onSwitchWeaponSlot={handleSwitchWeaponSlot}
        />
      )}

      <Overlays
        hud={hud}
        levels={LEVELS}
        completedLevels={completedLevels}
        achievementStore={achievementStore}
        savedSession={savedSession}
        exitPromptMode={exitPromptMode}
        webglError={webglError}
        user={user}
        profile={profile}
        authLoading={authLoading}
        cloudSaving={cloudSaving}
        lastSavedText={lastSavedText}
        authError={authError}
        activeRoom={activeRoom}
        onActiveRoomChange={setActiveRoom}
        onSignInGoogle={handleSignInGoogle}
        onSignOutGoogle={handleSignOutGoogle}
        onUpgradeStat={handleUpgradeStat}
        onManualCloudSave={handleManualCloudSave}
        onConnectRoomSocket={handleConnectRoomSocket}
        onLaunchCoopMatch={handleLaunchCoopMatch}
        onDisconnectRoomSocket={handleDisconnectRoomSocket}
        onStart={handleStart}
        onResume={handleResume}
        onRestart={handleRestart}
        onResumeSavedSession={handleResumeSavedSession}
        onDiscardSavedSession={handleDiscardSavedSession}
        onExitToMainMenu={handleExitToMainMenu}
        onSelectLevel={handleSelectLevel}
        onNextLevel={handleNextLevel}
        onQualityChange={handleQuality}
        onToggleMute={handleToggleMute}
        onLoadoutChange={handleLoadoutChange}
      />

      {/* Global Achievement / Level-Up Toast */}
      {toast && (
        <div
          className={`pointer-events-none fixed left-1/2 -translate-x-1/2 z-50 bg-[#101c2f]/95 border border-amber-400/55 rounded-lg px-4 py-2.5 flex items-center gap-3 max-w-md ${
            hud.bossActive && isActivePlay && !hud.paused ? 'top-24' : 'top-4'
          }`}
        >
          <div className="w-8 h-8 rounded-md bg-amber-400/15 border border-amber-400/35 flex items-center justify-center shrink-0">
            <Trophy className="w-4 h-4 text-amber-300" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-amber-300 leading-tight">
              {toast.badge} · {toast.title}
            </div>
            <div className="text-xs text-slate-100 font-medium truncate mt-0.5">
              {toast.detail}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
