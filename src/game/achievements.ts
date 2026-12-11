import type { SerializedInventoryState } from './inventory';
import type {
  BossState,
  EnemySpawnSpec,
  MissionPhase,
  RelayState,
} from './types';

export type AchievementId =
  | 'first_blood_15'
  | 'hunter_50'
  | 'destroyer_150'
  | 'no_hp_loss'
  | 'boss_slayer'
  | 'shield_master'
  | 'station_collector'
  | 'multi_sector_3';

export interface AchievementStats {
  totalKills: number;
  totalShieldAbsorbed: number;
  totalStationsCollected: number;
  bossesDefeated: number;
  flawlessClears: number;
  completedLevelIds: string[];
}

export interface AchievementStore {
  stats: AchievementStats;
  unlockedIds: AchievementId[];
}

export interface AchievementDefinition {
  id: AchievementId;
  title: string;
  description: string;
  target: number;
  unitLabel: string;
  rewardTitle: string;
  rewardKind: 'perk' | 'cosmetic';
  rewardSkinId?: 'chrome_plasma';
  rewardEffectId?: 'supernova_burst';
  rewardShieldId?: 'prism_aegis';
  getProgress: (stats: AchievementStats) => number;
}

export interface AchievementPerks {
  bonusMaxHp: number;
  bonusMaxShield: number;
  damageMult: number;
  shieldRegenMult: number;
  dashCooldownMult: number;
}

export const ACHIEVEMENTS: AchievementDefinition[] = [
  {
    id: 'first_blood_15',
    title: 'İlk Temas',
    description: 'Toplam 15 düşman makinesini etkisiz hale getir.',
    target: 15,
    unitLabel: 'Makine',
    rewardTitle: '+10 Kalıcı Maksimum Kalkan',
    rewardKind: 'perk',
    getProgress: (s) => s.totalKills,
  },
  {
    id: 'hunter_50',
    title: 'Avcı Birliği',
    description: 'Toplam 50 düşman makinesi yok et.',
    target: 50,
    unitLabel: 'Makine',
    rewardTitle: 'Özel Kaplama: Krom Plazma',
    rewardKind: 'cosmetic',
    rewardSkinId: 'chrome_plasma',
    getProgress: (s) => s.totalKills,
  },
  {
    id: 'no_hp_loss',
    title: 'Kusursuz Operasyon',
    description: 'Hiç Görevli Canı kaybetmeden bir bölümü tamamla.',
    target: 1,
    unitLabel: 'Bölüm',
    rewardTitle: 'Özel Mermi Efekti: Süpernova',
    rewardKind: 'cosmetic',
    rewardEffectId: 'supernova_burst',
    getProgress: (s) => s.flawlessClears,
  },
  {
    id: 'boss_slayer',
    title: 'Koruyucu Avcısı',
    description: 'Herhangi bir bölümün Ana Boss koruyucusunu yen.',
    target: 1,
    unitLabel: 'Boss',
    rewardTitle: '+15 Kalıcı Maksimum Can',
    rewardKind: 'perk',
    getProgress: (s) => s.bossesDefeated,
  },
  {
    id: 'shield_master',
    title: 'Aegis Uzmanı',
    description: 'Enerji Kalkanı ile toplam 200 hasar em.',
    target: 200,
    unitLabel: 'Hasar',
    rewardTitle: 'Özel Kalkan Rengi: Elmas Prizma',
    rewardKind: 'cosmetic',
    rewardShieldId: 'prism_aegis',
    getProgress: (s) => Math.floor(s.totalShieldAbsorbed),
  },
  {
    id: 'station_collector',
    title: 'Saha Mühendisi',
    description: 'Sahada açılan 6 İyileştirme veya Güç noktasını topla.',
    target: 6,
    unitLabel: 'Nokta',
    rewardTitle: '+%15 Kalkan Yenilenme Hızı',
    rewardKind: 'perk',
    getProgress: (s) => s.totalStationsCollected,
  },
  {
    id: 'multi_sector_3',
    title: 'Çoklu Cephe',
    description: '3 farklı bölümü başarıyla tamamla.',
    target: 3,
    unitLabel: 'Bölüm',
    rewardTitle: '-%15 Sıyrılma Bekleme Süresi',
    rewardKind: 'perk',
    getProgress: (s) => s.completedLevelIds.length,
  },
  {
    id: 'destroyer_150',
    title: 'Sektör Temizleyici',
    description: 'Toplam 150 düşman makinesi yok et.',
    target: 150,
    unitLabel: 'Makine',
    rewardTitle: '+%10 Kalıcı Silah Hasarı',
    rewardKind: 'perk',
    getProgress: (s) => s.totalKills,
  },
];

const ACHIEVEMENTS_STORAGE_KEY = 'sonhat_achievements_v1';
const SAVED_SESSION_STORAGE_KEY = 'sonhat_saved_session_v1';

export const DEFAULT_ACHIEVEMENT_STORE: AchievementStore = {
  stats: {
    totalKills: 0,
    totalShieldAbsorbed: 0,
    totalStationsCollected: 0,
    bossesDefeated: 0,
    flawlessClears: 0,
    completedLevelIds: [],
  },
  unlockedIds: [],
};

export function loadAchievementStore(): AchievementStore {
  try {
    const raw = window.localStorage.getItem(ACHIEVEMENTS_STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_ACHIEVEMENT_STORE);
    const parsed = JSON.parse(raw) as Partial<AchievementStore>;
    const stats: AchievementStats = {
      totalKills: Number(parsed.stats?.totalKills) || 0,
      totalShieldAbsorbed: Number(parsed.stats?.totalShieldAbsorbed) || 0,
      totalStationsCollected: Number(parsed.stats?.totalStationsCollected) || 0,
      bossesDefeated: Number(parsed.stats?.bossesDefeated) || 0,
      flawlessClears: Number(parsed.stats?.flawlessClears) || 0,
      completedLevelIds: Array.isArray(parsed.stats?.completedLevelIds)
        ? parsed.stats.completedLevelIds.filter((x): x is string => typeof x === 'string')
        : [],
    };
    const validIds = new Set(ACHIEVEMENTS.map((a) => a.id));
    const unlockedIds = Array.isArray(parsed.unlockedIds)
      ? parsed.unlockedIds.filter((x): x is AchievementId => validIds.has(x as AchievementId))
      : [];
    return { stats, unlockedIds };
  } catch {
    return structuredClone(DEFAULT_ACHIEVEMENT_STORE);
  }
}

export function saveAchievementStore(store: AchievementStore): void {
  try {
    window.localStorage.setItem(ACHIEVEMENTS_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore storage errors
  }
}

export function evaluateAchievements(
  store: AchievementStore,
): { nextStore: AchievementStore; newlyUnlocked: AchievementDefinition[] } {
  const unlockedSet = new Set(store.unlockedIds);
  const newlyUnlocked: AchievementDefinition[] = [];

  for (const def of ACHIEVEMENTS) {
    if (unlockedSet.has(def.id)) continue;
    if (def.getProgress(store.stats) >= def.target) {
      unlockedSet.add(def.id);
      newlyUnlocked.push(def);
    }
  }

  const nextStore: AchievementStore = {
    stats: store.stats,
    unlockedIds: Array.from(unlockedSet),
  };
  return { nextStore, newlyUnlocked };
}

export function computeAchievementPerks(unlockedIds: AchievementId[]): AchievementPerks {
  const has = (id: AchievementId) => unlockedIds.includes(id);
  return {
    bonusMaxHp: has('boss_slayer') ? 15 : 0,
    bonusMaxShield: has('first_blood_15') ? 10 : 0,
    damageMult: has('destroyer_150') ? 1.1 : 1.0,
    shieldRegenMult: has('station_collector') ? 1.15 : 1.0,
    dashCooldownMult: has('multi_sector_3') ? 0.85 : 1.0,
  };
}

export function getAchievementById(id: AchievementId): AchievementDefinition | undefined {
  return ACHIEVEMENTS.find((a) => a.id === id);
}

// ---- Mid-Mission Save & Resume Snapshot ----

export interface SavedEnemyState {
  type: 'walker' | 'scout';
  x: number;
  z: number;
  hp: number;
  maxHp: number;
}

export interface SavedStationState {
  kind: 'heal' | 'power';
  x: number;
  z: number;
}

export interface SavedSessionSnapshot {
  version: 1;
  savedAt: number;
  levelId: string;
  levelIndex: number;
  levelName: string;
  phase: MissionPhase;
  currentStage: number;
  completedWaves: number;
  enemiesDefeated: number;
  powerLevel: number;
  missionTime: number;
  tookHealthDamage: boolean;
  playerX: number;
  playerZ: number;
  camYaw: number;
  camPitch: number;
  playerHp: number;
  playerEnergy?: number;
  playerShield: number;
  shieldActive: boolean;
  shieldBroken: boolean;
  inventory?: SerializedInventoryState;
  relayState: RelayState;
  relayX: number;
  relayZ: number;
  relayHp: number;
  relayCharge: number;
  wave1ChargeAnnounced: boolean;
  bossState: BossState;
  bossX: number;
  bossZ: number;
  bossHp: number;
  stageIntermissionTimer: number;
  pendingNextStage: number | 'BOSS' | null;
  activeEnemies: SavedEnemyState[];
  pendingSpawns: Array<{ spec: EnemySpawnSpec; timer: number }>;
  activeStations: SavedStationState[];
}

export function loadSavedSession(): SavedSessionSnapshot | null {
  try {
    const raw = window.localStorage.getItem(SAVED_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedSessionSnapshot>;
    if (parsed.version !== 1 || !parsed.levelId || !parsed.phase) return null;
    const validPhases: MissionPhase[] = [
      'WAVE1_DEFEND_A',
      'TRANSPORT_TO_B',
      'WAVE2_DEFEND_B',
      'STAGE_COMBAT',
      'BOSS',
    ];
    if (!validPhases.includes(parsed.phase)) return null;
    return parsed as SavedSessionSnapshot;
  } catch {
    return null;
  }
}

export function persistSavedSession(session: SavedSessionSnapshot): void {
  try {
    window.localStorage.setItem(SAVED_SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // ignore storage errors
  }
}

export function clearSavedSession(): void {
  try {
    window.localStorage.removeItem(SAVED_SESSION_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}
