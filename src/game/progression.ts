import { type User, signInWithPopup, signOut } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { AchievementId } from './achievements';
import { type WeaponLoadout, loadSavedLoadout } from './customization';
import { OperationType, auth, db, googleProvider, handleFirestoreError } from './firebase';
import {
  type SerializedInventoryState,
  WEAPON_DEFS,
  createInitialInventoryState,
} from './inventory';

export interface PlayerUpgrades {
  vitality: number; // +12 Max HP per level
  firepower: number; // +6% Weapon Damage per level
  shieldMastery: number; // +12 Max Shield & +6% Shield Regen per level
  agility: number; // +3% Move Speed & -4% Dash Cooldown per level
  packCapacity: number; // +18 Backpack Capacity per level
}

export type UpgradeKey = keyof PlayerUpgrades;

export interface UpgradeBonuses {
  bonusMaxHp: number;
  damageMult: number;
  bonusMaxShield: number;
  shieldRegenMult: number;
  moveSpeedMult: number;
  dashCooldownMult: number;
  bonusPackWeight: number;
}

export interface PlayerLifetimeStats {
  totalKills: number;
  bossesDefeated: number;
  missionsCompleted: number;
  flawlessClears: number;
  totalShieldAbsorbed: number;
  totalStationsCollected: number;
}

export interface PlayerProfileData {
  uid: string;
  displayName: string;
  photoURL: string;
  level: number;
  xp: number;
  credits: number;
  skillPoints: number;
  upgrades: PlayerUpgrades;
  stats: PlayerLifetimeStats;
  unlockedAchievements: AchievementId[];
  completedLevels: string[];
  loadout: WeaponLoadout;
  savedInventory: SerializedInventoryState;
}

export interface CoopRoomData {
  id: string;
  roomCode: string;
  hostUid: string;
  hostName: string;
  mapId: string;
  mapName: string;
  status: 'waiting' | 'playing' | 'finished';
  maxPlayers: number;
  playerCount: number;
  memberUids: string[];
  difficultyMult: number;
  stage: number;
}

export interface RoomMemberData {
  uid: string;
  displayName: string;
  level: number;
  ready: boolean;
  weaponLabel: string;
}

export interface DifficultyScaling {
  playerCount: number;
  label: string;
  enemyHpMult: number;
  enemyCountMult: number;
  bossHpMult: number;
  difficultyMult: number;
  xpBonusPct: number;
}

export const UPGRADE_CATALOG: Array<{
  key: UpgradeKey;
  title: string;
  effectPerLevel: string;
  maxLevel: number;
}> = [
  {
    key: 'vitality',
    title: 'Dayanıklılık',
    effectPerLevel: '+12 Maks. Görevli Canı',
    maxLevel: 10,
  },
  {
    key: 'firepower',
    title: 'Ateş Gücü',
    effectPerLevel: '+%6 Silah Hasarı',
    maxLevel: 10,
  },
  {
    key: 'shieldMastery',
    title: 'Kalkan Mühendisliği',
    effectPerLevel: '+12 Maks. Kalkan · +%6 Dolum',
    maxLevel: 10,
  },
  {
    key: 'agility',
    title: 'Taktik Çeviklik',
    effectPerLevel: '+%3 Hız · -%4 Sıyrılma Süresi',
    maxLevel: 10,
  },
  {
    key: 'packCapacity',
    title: 'Lojistik & Çanta',
    effectPerLevel: '+18 Çanta Kapasitesi',
    maxLevel: 10,
  },
];

export const DEFAULT_UPGRADES: PlayerUpgrades = {
  vitality: 0,
  firepower: 0,
  shieldMastery: 0,
  agility: 0,
  packCapacity: 0,
};

export function computeUpgradeBonuses(u: PlayerUpgrades): UpgradeBonuses {
  return {
    bonusMaxHp: u.vitality * 12,
    damageMult: 1 + u.firepower * 0.06,
    bonusMaxShield: u.shieldMastery * 12,
    shieldRegenMult: 1 + u.shieldMastery * 0.06,
    moveSpeedMult: 1 + u.agility * 0.03,
    dashCooldownMult: Math.max(0.6, 1 - u.agility * 0.04),
    bonusPackWeight: u.packCapacity * 18,
  };
}

export function getXpForNextLevel(level: number): number {
  return Math.round(140 + (level - 1) * 85 + Math.pow(level - 1, 1.35) * 28);
}

export function getUpgradeCreditCost(currentLevel: number): number {
  return 80 + currentLevel * 65;
}

export function computeDifficultyScaling(rawCount: number): DifficultyScaling {
  const playerCount = Math.max(1, Math.min(4, Math.round(rawCount)));
  if (playerCount === 1) {
    return {
      playerCount: 1,
      label: 'Tek Kişilik (1.0x)',
      enemyHpMult: 1.0,
      enemyCountMult: 1.0,
      bossHpMult: 1.0,
      difficultyMult: 1.0,
      xpBonusPct: 0,
    };
  }
  if (playerCount === 2) {
    return {
      playerCount: 2,
      label: '2 Oyuncu · Zorlu (1.45x)',
      enemyHpMult: 1.45,
      enemyCountMult: 1.35,
      bossHpMult: 1.6,
      difficultyMult: 1.45,
      xpBonusPct: 25,
    };
  }
  if (playerCount === 3) {
    return {
      playerCount: 3,
      label: '3 Oyuncu · Ağır Baskın (1.95x)',
      enemyHpMult: 1.95,
      enemyCountMult: 1.7,
      bossHpMult: 2.2,
      difficultyMult: 1.95,
      xpBonusPct: 50,
    };
  }
  return {
    playerCount: 4,
    label: '4 Oyuncu · Kabus Seviyesi (2.5x)',
    enemyHpMult: 2.5,
    enemyCountMult: 2.0,
    bossHpMult: 2.85,
    difficultyMult: 2.5,
    xpBonusPct: 85,
  };
}

export function applyXpAndCredits(
  profile: PlayerProfileData,
  gainedXp: number,
  gainedCredits: number,
): { next: PlayerProfileData; leveledUp: boolean } {
  let level = profile.level;
  let xp = profile.xp + Math.max(0, Math.round(gainedXp));
  let skillPoints = profile.skillPoints;
  let credits = profile.credits + Math.max(0, Math.round(gainedCredits));
  let leveledUp = false;

  while (level < 100) {
    const needed = getXpForNextLevel(level);
    if (xp >= needed) {
      xp -= needed;
      level += 1;
      skillPoints = Math.min(200, skillPoints + 1);
      credits += 50;
      leveledUp = true;
    } else {
      break;
    }
  }

  return {
    next: {
      ...profile,
      level,
      xp,
      credits: Math.min(10000000, credits),
      skillPoints,
    },
    leveledUp,
  };
}

function sanitizeDisplayName(name: string | null | undefined): string {
  const clean = (name || 'Operatif').trim().slice(0, 48);
  return clean.length > 0 ? clean : 'Operatif';
}

function sanitizeInventory(inv: SerializedInventoryState | undefined): SerializedInventoryState {
  const fallback = createInitialInventoryState();
  if (!inv) return fallback;
  const weapons: [SerializedInventoryState['weapons'][0], SerializedInventoryState['weapons'][1]] = [
    inv.weapons?.[0] ? { ...inv.weapons[0] } : null,
    inv.weapons?.[1] ? { ...inv.weapons[1] } : null,
  ];
  if (!weapons[0] && !weapons[1]) {
    weapons[0] = fallback.weapons[0];
  }
  return {
    weapons,
    activeWeaponSlot: inv.activeWeaponSlot === 1 && weapons[1] ? 1 : 0,
    helmet: inv.helmet ? { ...inv.helmet } : null,
    vest: inv.vest ? { ...inv.vest } : null,
    backpack: inv.backpack ? { ...inv.backpack } : fallback.backpack,
    shieldCore: inv.shieldCore ? { ...inv.shieldCore } : fallback.shieldCore,
    bagItems: Array.isArray(inv.bagItems) ? inv.bagItems.slice(0, 32) : fallback.bagItems,
  };
}

function sanitizeUpgrades(raw: Partial<PlayerUpgrades> | undefined): PlayerUpgrades {
  const clampLvl = (v: unknown) =>
    Math.max(0, Math.min(10, Math.floor(Number(v) || 0)));
  return {
    vitality: clampLvl(raw?.vitality),
    firepower: clampLvl(raw?.firepower),
    shieldMastery: clampLvl(raw?.shieldMastery),
    agility: clampLvl(raw?.agility),
    packCapacity: clampLvl(raw?.packCapacity),
  };
}

export function createDefaultProfile(user: User): PlayerProfileData {
  return {
    uid: user.uid,
    displayName: sanitizeDisplayName(user.displayName),
    photoURL: (user.photoURL || '').slice(0, 300),
    level: 1,
    xp: 0,
    credits: 120,
    skillPoints: 1,
    upgrades: { ...DEFAULT_UPGRADES },
    stats: {
      totalKills: 0,
      bossesDefeated: 0,
      missionsCompleted: 0,
      flawlessClears: 0,
      totalShieldAbsorbed: 0,
      totalStationsCollected: 0,
    },
    unlockedAchievements: [],
    completedLevels: [],
    loadout: loadSavedLoadout(),
    savedInventory: createInitialInventoryState(),
  };
}

export async function signInWithGoogleAccount(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutGoogleAccount(): Promise<void> {
  await signOut(auth);
}

export async function loadOrCreatePlayerProfile(user: User): Promise<PlayerProfileData> {
  const path = `players/${user.uid}`;
  const ref = doc(db, 'players', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data() as Partial<PlayerProfileData>;
      return {
        uid: user.uid,
        displayName: sanitizeDisplayName(data.displayName || user.displayName),
        photoURL: String(data.photoURL || user.photoURL || '').slice(0, 300),
        level: Math.max(1, Math.min(100, Math.floor(Number(data.level) || 1))),
        xp: Math.max(0, Math.floor(Number(data.xp) || 0)),
        credits: Math.max(0, Math.floor(Number(data.credits) || 0)),
        skillPoints: Math.max(0, Math.min(200, Math.floor(Number(data.skillPoints) || 0))),
        upgrades: sanitizeUpgrades(data.upgrades),
        stats: {
          totalKills: Math.max(0, Math.floor(Number(data.stats?.totalKills) || 0)),
          bossesDefeated: Math.max(0, Math.floor(Number(data.stats?.bossesDefeated) || 0)),
          missionsCompleted: Math.max(0, Math.floor(Number(data.stats?.missionsCompleted) || 0)),
          flawlessClears: Math.max(0, Math.floor(Number(data.stats?.flawlessClears) || 0)),
          totalShieldAbsorbed: Math.max(0, Math.floor(Number(data.stats?.totalShieldAbsorbed) || 0)),
          totalStationsCollected: Math.max(
            0,
            Math.floor(Number(data.stats?.totalStationsCollected) || 0),
          ),
        },
        unlockedAchievements: Array.isArray(data.unlockedAchievements)
          ? data.unlockedAchievements.slice(0, 20)
          : [],
        completedLevels: Array.isArray(data.completedLevels)
          ? data.completedLevels.slice(0, 20)
          : [],
        loadout: data.loadout
          ? {
              skinId: data.loadout.skinId,
              effectId: data.loadout.effectId,
              shieldStyleId: data.loadout.shieldStyleId,
            }
          : loadSavedLoadout(),
        savedInventory: sanitizeInventory(data.savedInventory),
      };
    }

    const fresh = createDefaultProfile(user);
    const batch = writeBatch(db);
    batch.set(ref, {
      ...fresh,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return fresh;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function savePlayerProfileToCloud(profile: PlayerProfileData): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== profile.uid) return;
  const path = `players/${profile.uid}`;
  const ref = doc(db, 'players', profile.uid);
  const safeInv = sanitizeInventory(profile.savedInventory);
  const payload = {
    displayName: sanitizeDisplayName(profile.displayName),
    photoURL: (profile.photoURL || '').slice(0, 300),
    level: Math.max(1, Math.min(100, Math.floor(profile.level))),
    xp: Math.max(0, Math.min(10000000, Math.floor(profile.xp))),
    credits: Math.max(0, Math.min(10000000, Math.floor(profile.credits))),
    skillPoints: Math.max(0, Math.min(200, Math.floor(profile.skillPoints))),
    upgrades: sanitizeUpgrades(profile.upgrades),
    stats: {
      totalKills: Math.max(0, Math.floor(profile.stats.totalKills)),
      bossesDefeated: Math.max(0, Math.floor(profile.stats.bossesDefeated)),
      missionsCompleted: Math.max(0, Math.floor(profile.stats.missionsCompleted)),
      flawlessClears: Math.max(0, Math.floor(profile.stats.flawlessClears)),
      totalShieldAbsorbed: Math.max(0, Math.floor(profile.stats.totalShieldAbsorbed)),
      totalStationsCollected: Math.max(0, Math.floor(profile.stats.totalStationsCollected)),
    },
    unlockedAchievements: profile.unlockedAchievements.slice(0, 20),
    completedLevels: profile.completedLevels.slice(0, 20),
    loadout: {
      skinId: profile.loadout.skinId,
      effectId: profile.loadout.effectId,
      shieldStyleId: profile.loadout.shieldStyleId,
    },
    savedInventory: safeInv,
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---- 4-Player Co-op Room Operations ----

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function getPrimaryWeaponLabel(profile: PlayerProfileData): string {
  const active =
    profile.savedInventory.weapons[profile.savedInventory.activeWeaponSlot] ||
    profile.savedInventory.weapons[0];
  if (!active) return WEAPON_DEFS.ar_pulse.shortName;
  return WEAPON_DEFS[active.weaponId]?.name || WEAPON_DEFS.ar_pulse.name;
}

export async function createCoopRoom(
  user: User,
  profile: PlayerProfileData,
  mapId: string,
  mapName: string,
): Promise<CoopRoomData> {
  const roomCode = generateRoomCode();
  const roomId = `room_${roomCode.toLowerCase()}_${Date.now().toString(36)}`;
  const path = `rooms/${roomId}`;
  const roomRef = doc(db, 'rooms', roomId);
  const memberRef = doc(db, 'rooms', roomId, 'members', user.uid);

  const hostName = sanitizeDisplayName(profile.displayName || user.displayName);
  const safeMapName = mapName.slice(0, 64);

  try {
    const batch = writeBatch(db);
    batch.set(roomRef, {
      roomCode,
      hostUid: user.uid,
      hostName,
      mapId: mapId.slice(0, 48),
      mapName: safeMapName,
      status: 'waiting',
      maxPlayers: 4,
      playerCount: 1,
      memberUids: [user.uid],
      difficultyMult: 1.0,
      stage: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(memberRef, {
      uid: user.uid,
      displayName: hostName,
      level: profile.level,
      ready: true,
      weaponLabel: getPrimaryWeaponLabel(profile).slice(0, 48),
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    return {
      id: roomId,
      roomCode,
      hostUid: user.uid,
      hostName,
      mapId,
      mapName: safeMapName,
      status: 'waiting',
      maxPlayers: 4,
      playerCount: 1,
      memberUids: [user.uid],
      difficultyMult: 1.0,
      stage: 1,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function joinCoopRoom(
  user: User,
  profile: PlayerProfileData,
  roomId: string,
): Promise<CoopRoomData> {
  const path = `rooms/${roomId}`;
  const roomRef = doc(db, 'rooms', roomId);
  const memberRef = doc(db, 'rooms', roomId, 'members', user.uid);

  try {
    const snap = await getDoc(roomRef);
    if (!snap.exists()) {
      throw new Error('Oda bulunamadı.');
    }
    const data = snap.data() as Omit<CoopRoomData, 'id'>;
    if (data.memberUids.includes(user.uid)) {
      return { id: roomId, ...data };
    }
    if (data.status !== 'waiting') {
      throw new Error('Bu oda çoktan operasyona başladı.');
    }
    if (data.playerCount >= 4 || data.memberUids.length >= 4) {
      throw new Error('Oda dolu (4/4).');
    }

    const nextMembers = [...data.memberUids, user.uid];
    const scaling = computeDifficultyScaling(nextMembers.length);

    const batch = writeBatch(db);
    batch.update(roomRef, {
      memberUids: nextMembers,
      playerCount: nextMembers.length,
      difficultyMult: scaling.difficultyMult,
      updatedAt: serverTimestamp(),
    });
    batch.set(memberRef, {
      uid: user.uid,
      displayName: sanitizeDisplayName(profile.displayName || user.displayName),
      level: profile.level,
      ready: false,
      weaponLabel: getPrimaryWeaponLabel(profile).slice(0, 48),
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    return {
      id: roomId,
      ...data,
      memberUids: nextMembers,
      playerCount: nextMembers.length,
      difficultyMult: scaling.difficultyMult,
    };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('Oda') || error.message.includes('dolu'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function joinCoopRoomByCode(
  user: User,
  profile: PlayerProfileData,
  rawCode: string,
): Promise<CoopRoomData> {
  const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
  if (code.length < 4) {
    throw new Error('Geçerli bir oda kodu girin.');
  }
  const path = 'rooms';
  try {
    const q = query(
      collection(db, 'rooms'),
      where('status', '==', 'waiting'),
      where('roomCode', '==', code),
      limit(5),
    );
    const snap = await getDocs(q);
    if (snap.empty) {
      throw new Error(`"${code}" kodlu açık oda bulunamadı.`);
    }
    return await joinCoopRoom(user, profile, snap.docs[0].id);
  } catch (error) {
    if (error instanceof Error && (error.message.includes('kodlu') || error.message.includes('Oda'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function leaveCoopRoom(uid: string, room: CoopRoomData): Promise<void> {
  const path = `rooms/${room.id}`;
  const roomRef = doc(db, 'rooms', room.id);
  const memberRef = doc(db, 'rooms', room.id, 'members', uid);
  try {
    const remaining = room.memberUids.filter((id) => id !== uid);
    if (room.hostUid === uid && remaining.length === 0) {
      await deleteDoc(memberRef).catch(() => {});
      await deleteDoc(roomRef);
      return;
    }
    if (room.status === 'finished') {
      await deleteDoc(memberRef).catch(() => {});
      return;
    }
    const scaling = computeDifficultyScaling(Math.max(1, remaining.length));
    const batch = writeBatch(db);
    batch.update(roomRef, {
      memberUids: remaining,
      playerCount: remaining.length,
      difficultyMult: scaling.difficultyMult,
      updatedAt: serverTimestamp(),
    });
    batch.delete(memberRef);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setMemberReady(
  roomId: string,
  uid: string,
  ready: boolean,
): Promise<void> {
  const path = `rooms/${roomId}/members/${uid}`;
  try {
    await updateDoc(doc(db, 'rooms', roomId, 'members', uid), {
      ready,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCoopRoomMap(
  roomId: string,
  mapId: string,
  mapName: string,
): Promise<void> {
  const path = `rooms/${roomId}`;
  try {
    await updateDoc(doc(db, 'rooms', roomId), {
      mapId: mapId.slice(0, 48),
      mapName: mapName.slice(0, 64),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function startCoopRoomMatch(roomId: string, playerCount: number): Promise<void> {
  const path = `rooms/${roomId}`;
  const scaling = computeDifficultyScaling(playerCount);
  try {
    await updateDoc(doc(db, 'rooms', roomId), {
      status: 'playing',
      stage: 1,
      difficultyMult: scaling.difficultyMult,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function finishCoopRoomMatch(roomId: string): Promise<void> {
  const path = `rooms/${roomId}`;
  try {
    await updateDoc(doc(db, 'rooms', roomId), {
      status: 'finished',
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-critical if room was already closed
  }
}

export function subscribeOpenCoopRooms(
  onUpdate: (rooms: CoopRoomData[]) => void,
): () => void {
  const path = 'rooms';
  const q = query(collection(db, 'rooms'), where('status', '==', 'waiting'), limit(20));
  return onSnapshot(
    q,
    (snap) => {
      const list: CoopRoomData[] = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CoopRoomData, 'id'>),
        }))
        .filter((r) => r.playerCount > 0 && r.playerCount <= 4);
      onUpdate(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeActiveCoopRoom(
  roomId: string,
  onRoom: (room: CoopRoomData | null) => void,
  onMembers: (members: RoomMemberData[]) => void,
): () => void {
  const roomPath = `rooms/${roomId}`;
  const membersPath = `rooms/${roomId}/members`;

  const unsubRoom = onSnapshot(
    doc(db, 'rooms', roomId),
    (snap) => {
      if (!snap.exists()) {
        onRoom(null);
        return;
      }
      onRoom({ id: snap.id, ...(snap.data() as Omit<CoopRoomData, 'id'>) });
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, roomPath);
    },
  );

  const unsubMembers = onSnapshot(
    query(collection(db, 'rooms', roomId, 'members'), limit(4)),
    (snap) => {
      const list = snap.docs.map((d) => d.data() as RoomMemberData);
      onMembers(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, membersPath);
    },
  );

  return () => {
    unsubRoom();
    unsubMembers();
  };
}
