export type WeaponArchetypeId = 'ar_pulse' | 'smg_rapid' | 'shotgun_scatter' | 'dmr_sniper';

export type AmmoType = 'energy_cell' | 'plasma_shell' | 'heavy_core';

export type GearTier = 1 | 2 | 3;

export type ConsumableKind =
  | 'medkit'
  | 'bandage'
  | 'energy_drink'
  | 'adrenaline'
  | 'shield_cell'
  | 'relay_kit';

export type LootCategory =
  | 'weapon'
  | 'helmet'
  | 'vest'
  | 'backpack'
  | 'shield_core'
  | 'consumable'
  | 'ammo';

export interface WeaponDef {
  id: WeaponArchetypeId;
  name: string;
  shortName: string;
  classLabel: string;
  ammoType: AmmoType;
  damage: number;
  fireCooldown: number;
  magSize: number;
  reloadTime: number;
  pellets: number;
  spread: number;
  shotSpeed: number;
  recoil: number;
  soundPitch: number;
  tier: GearTier;
  weight: number;
  barrelScale: [number, number, number];
}

export interface AmmoDef {
  type: AmmoType;
  name: string;
  shortName: string;
  unitWeight: number;
  defaultPack: number;
  accentHex: number;
  cssColor: string;
}

export interface ConsumableDef {
  kind: ConsumableKind;
  name: string;
  shortName: string;
  description: string;
  hotkey: string;
  castTime: number;
  weight: number;
  tier: GearTier;
  healAmount: number;
  energyAmount: number;
  shieldAmount: number;
  relayRepairAmount: number;
  accentHex: number;
  cssColor: string;
}

export interface ArmorPiece {
  slot: 'helmet' | 'vest';
  tier: GearTier;
  name: string;
  durability: number;
  maxDurability: number;
  reduction: number; // 0..1 damage reduction fraction
}

export interface BackpackGear {
  tier: GearTier;
  name: string;
  maxWeight: number;
}

export interface ShieldCoreGear {
  tier: GearTier;
  name: string;
  bonusMaxShield: number;
  regenMult: number;
}

export interface WeaponInstance {
  uid: string;
  weaponId: WeaponArchetypeId;
  ammoInMag: number;
}

export interface InventoryItem {
  id: string;
  category: LootCategory;
  name: string;
  subtitle: string;
  tier: GearTier;
  quantity: number;
  unitWeight: number;
  weaponId?: WeaponArchetypeId;
  ammoInMag?: number;
  durability?: number;
  maxDurability?: number;
  consumableKind?: ConsumableKind;
  ammoType?: AmmoType;
}

export interface GroundLootPreview {
  id: string;
  item: InventoryItem;
  distance: number;
  isAirdrop?: boolean;
}

export interface ActiveUseAction {
  kind: ConsumableKind;
  label: string;
  elapsed: number;
  duration: number;
}

export interface InventorySnapshot {
  weapons: [WeaponInstance | null, WeaponInstance | null];
  activeWeaponSlot: 0 | 1;
  reloading: boolean;
  reloadProgress: number; // 0..1
  helmet: ArmorPiece | null;
  vest: ArmorPiece | null;
  backpack: BackpackGear;
  shieldCore: ShieldCoreGear;
  bagItems: InventoryItem[];
  usedWeight: number;
  maxWeight: number;
  ammoCounts: Record<AmmoType, number>;
  consumableCounts: Record<ConsumableKind, number>;
  nearbyLoot: GroundLootPreview[];
  nearestLoot: GroundLootPreview | null;
  activeUse: ActiveUseAction | null;
}

export interface SerializedInventoryState {
  weapons: [WeaponInstance | null, WeaponInstance | null];
  activeWeaponSlot: 0 | 1;
  helmet: ArmorPiece | null;
  vest: ArmorPiece | null;
  backpack: BackpackGear;
  shieldCore: ShieldCoreGear;
  bagItems: InventoryItem[];
}

export const WEAPON_DEFS: Record<WeaponArchetypeId, WeaponDef> = {
  ar_pulse: {
    id: 'ar_pulse',
    name: 'MK-07 Plazma Tüfeği',
    shortName: 'MK-07',
    classLabel: 'Taarruz Tüfeği',
    ammoType: 'energy_cell',
    damage: 22,
    fireCooldown: 0.16,
    magSize: 30,
    reloadTime: 1.5,
    pellets: 1,
    spread: 0.008,
    shotSpeed: 64,
    recoil: 0.55,
    soundPitch: 1.0,
    tier: 1,
    weight: 24,
    barrelScale: [1.0, 1.0, 1.0],
  },
  smg_rapid: {
    id: 'smg_rapid',
    name: 'MP-X Seri Makineli',
    shortName: 'MP-X',
    classLabel: 'Hafif Makineli',
    ammoType: 'energy_cell',
    damage: 15,
    fireCooldown: 0.095,
    magSize: 38,
    reloadTime: 1.25,
    pellets: 1,
    spread: 0.022,
    shotSpeed: 60,
    recoil: 0.36,
    soundPitch: 1.32,
    tier: 2,
    weight: 18,
    barrelScale: [0.92, 0.94, 0.76],
  },
  shotgun_scatter: {
    id: 'shotgun_scatter',
    name: 'V-90 Taktik Pompalı',
    shortName: 'V-90',
    classLabel: 'Pompalı Tüfek',
    ammoType: 'plasma_shell',
    damage: 15,
    fireCooldown: 0.62,
    magSize: 8,
    reloadTime: 1.75,
    pellets: 5,
    spread: 0.068,
    shotSpeed: 54,
    recoil: 1.05,
    soundPitch: 0.66,
    tier: 2,
    weight: 26,
    barrelScale: [1.24, 1.12, 0.95],
  },
  dmr_sniper: {
    id: 'dmr_sniper',
    name: 'S-44 Keskin Nişancı',
    shortName: 'S-44',
    classLabel: 'Keskin Nişancı',
    ammoType: 'heavy_core',
    damage: 62,
    fireCooldown: 0.54,
    magSize: 10,
    reloadTime: 1.7,
    pellets: 1,
    spread: 0.002,
    shotSpeed: 86,
    recoil: 0.95,
    soundPitch: 0.78,
    tier: 3,
    weight: 28,
    barrelScale: [0.95, 0.98, 1.38],
  },
};

export const AMMO_DEFS: Record<AmmoType, AmmoDef> = {
  energy_cell: {
    type: 'energy_cell',
    name: '5.56 Enerji Hücresi',
    shortName: '5.56',
    unitWeight: 0.3,
    defaultPack: 30,
    accentHex: 0x38bdf8,
    cssColor: '#38bdf8',
  },
  plasma_shell: {
    type: 'plasma_shell',
    name: '12G Plazma Fişeği',
    shortName: '12G',
    unitWeight: 0.9,
    defaultPack: 10,
    accentHex: 0xf97316,
    cssColor: '#f97316',
  },
  heavy_core: {
    type: 'heavy_core',
    name: '7.62 Ağır Çekirdek',
    shortName: '7.62',
    unitWeight: 0.75,
    defaultPack: 12,
    accentHex: 0xfacc15,
    cssColor: '#facc15',
  },
};

export const CONSUMABLE_DEFS: Record<ConsumableKind, ConsumableDef> = {
  medkit: {
    kind: 'medkit',
    name: 'İlk Yardım Kiti',
    shortName: 'Kit',
    description: '+65 Görevli Canı yeniler.',
    hotkey: '4',
    castTime: 1.9,
    weight: 12,
    tier: 2,
    healAmount: 65,
    energyAmount: 0,
    shieldAmount: 0,
    relayRepairAmount: 0,
    accentHex: 0x34d399,
    cssColor: '#34d399',
  },
  bandage: {
    kind: 'bandage',
    name: 'Bandaj',
    shortName: 'Bandaj',
    description: '+24 Görevli Canı hızla onarır.',
    hotkey: '5',
    castTime: 0.95,
    weight: 4,
    tier: 1,
    healAmount: 24,
    energyAmount: 0,
    shieldAmount: 0,
    relayRepairAmount: 0,
    accentHex: 0x6ee7b7,
    cssColor: '#6ee7b7',
  },
  energy_drink: {
    kind: 'energy_drink',
    name: 'Enerji İçeceği',
    shortName: 'Enerji',
    description: '+42 Enerji (Can yeniler ve hız verir).',
    hotkey: '6',
    castTime: 1.05,
    weight: 6,
    tier: 1,
    healAmount: 0,
    energyAmount: 42,
    shieldAmount: 0,
    relayRepairAmount: 0,
    accentHex: 0xfbbf24,
    cssColor: '#fbbf24',
  },
  adrenaline: {
    kind: 'adrenaline',
    name: 'Adrenalin Şırıngası',
    shortName: 'Adren.',
    description: '+80 Enerji ve +15 Can takviyesi.',
    hotkey: '7',
    castTime: 1.5,
    weight: 10,
    tier: 3,
    healAmount: 15,
    energyAmount: 80,
    shieldAmount: 0,
    relayRepairAmount: 0,
    accentHex: 0xf59e0b,
    cssColor: '#f59e0b',
  },
  shield_cell: {
    kind: 'shield_cell',
    name: 'Kalkan Bataryası',
    shortName: 'Batarya',
    description: '+60 Enerji Kalkanı anında yükler.',
    hotkey: '8',
    castTime: 1.15,
    weight: 8,
    tier: 2,
    healAmount: 0,
    energyAmount: 0,
    shieldAmount: 60,
    relayRepairAmount: 0,
    accentHex: 0x22d3ee,
    cssColor: '#22d3ee',
  },
  relay_kit: {
    kind: 'relay_kit',
    name: 'Röle Tamir Kiti',
    shortName: 'Röle',
    description: '+55 Röle Bütünlüğü onarır.',
    hotkey: '9',
    castTime: 1.35,
    weight: 10,
    tier: 2,
    healAmount: 0,
    energyAmount: 0,
    shieldAmount: 0,
    relayRepairAmount: 55,
    accentHex: 0x60a5fa,
    cssColor: '#60a5fa',
  },
};

export const QUICK_CONSUMABLE_ORDER: ConsumableKind[] = [
  'medkit',
  'bandage',
  'energy_drink',
  'adrenaline',
  'shield_cell',
];

let uidCounter = 1;
export function nextLootUid(prefix = 'item'): string {
  uidCounter += 1;
  return `${prefix}_${uidCounter}_${Math.floor(Math.random() * 999)}`;
}

export function createHelmetGear(tier: GearTier): ArmorPiece {
  const table: Record<GearTier, { name: string; dur: number; red: number }> = {
    1: { name: 'Kask Sv.1', dur: 85, red: 0.12 },
    2: { name: 'Taktik Kask Sv.2', dur: 140, red: 0.2 },
    3: { name: 'Zırhlı Vizör Kask Sv.3', dur: 210, red: 0.28 },
  };
  const cfg = table[tier];
  return {
    slot: 'helmet',
    tier,
    name: cfg.name,
    durability: cfg.dur,
    maxDurability: cfg.dur,
    reduction: cfg.red,
  };
}

export function createVestGear(tier: GearTier): ArmorPiece {
  const table: Record<GearTier, { name: string; dur: number; red: number }> = {
    1: { name: 'Hafif Yelek Sv.1', dur: 110, red: 0.16 },
    2: { name: 'Kompozit Yelek Sv.2', dur: 175, red: 0.26 },
    3: { name: 'Ağır Karbon Zırh Sv.3', dur: 250, red: 0.36 },
  };
  const cfg = table[tier];
  return {
    slot: 'vest',
    tier,
    name: cfg.name,
    durability: cfg.dur,
    maxDurability: cfg.dur,
    reduction: cfg.red,
  };
}

export function createBackpackGear(tier: GearTier): BackpackGear {
  const table: Record<GearTier, { name: string; cap: number }> = {
    1: { name: 'Sırt Çantası Sv.1', cap: 135 },
    2: { name: 'Taktik Çanta Sv.2', cap: 195 },
    3: { name: 'Komando Çantası Sv.3', cap: 265 },
  };
  const cfg = table[tier];
  return {
    tier,
    name: cfg.name,
    maxWeight: cfg.cap,
  };
}

export function createShieldCoreGear(tier: GearTier): ShieldCoreGear {
  const table: Record<GearTier, { name: string; bonus: number; regen: number }> = {
    1: { name: 'Kalkan Çekirdeği Sv.1', bonus: 0, regen: 1.0 },
    2: { name: 'Güçlendirilmiş Çekirdek Sv.2', bonus: 30, regen: 1.2 },
    3: { name: 'Aegis Çekirdeği Sv.3', bonus: 65, regen: 1.4 },
  };
  const cfg = table[tier];
  return {
    tier,
    name: cfg.name,
    bonusMaxShield: cfg.bonus,
    regenMult: cfg.regen,
  };
}

export function createWeaponLootItem(
  weaponId: WeaponArchetypeId,
  ammoInMag?: number,
): InventoryItem {
  const def = WEAPON_DEFS[weaponId];
  return {
    id: nextLootUid('wpn'),
    category: 'weapon',
    name: def.name,
    subtitle: `${def.classLabel} · ${AMMO_DEFS[def.ammoType].shortName}`,
    tier: def.tier,
    quantity: 1,
    unitWeight: def.weight,
    weaponId,
    ammoInMag: ammoInMag ?? def.magSize,
  };
}

export function createArmorLootItem(slot: 'helmet' | 'vest', tier: GearTier, durability?: number): InventoryItem {
  const piece = slot === 'helmet' ? createHelmetGear(tier) : createVestGear(tier);
  const dur = durability !== undefined ? Math.min(piece.maxDurability, Math.max(1, durability)) : piece.maxDurability;
  return {
    id: nextLootUid(slot),
    category: slot,
    name: piece.name,
    subtitle: `-%${Math.round(piece.reduction * 100)} Hasar · ${Math.round(dur)}/${piece.maxDurability}`,
    tier,
    quantity: 1,
    unitWeight: slot === 'helmet' ? 10 : 14,
    durability: dur,
    maxDurability: piece.maxDurability,
  };
}

export function createBackpackLootItem(tier: GearTier): InventoryItem {
  const gear = createBackpackGear(tier);
  return {
    id: nextLootUid('bag'),
    category: 'backpack',
    name: gear.name,
    subtitle: `Kapasite: ${gear.maxWeight}`,
    tier,
    quantity: 1,
    unitWeight: 0,
  };
}

export function createShieldCoreLootItem(tier: GearTier): InventoryItem {
  const core = createShieldCoreGear(tier);
  return {
    id: nextLootUid('core'),
    category: 'shield_core',
    name: core.name,
    subtitle: `+${core.bonusMaxShield} Kalkan · x${core.regenMult.toFixed(1)} Dolum`,
    tier,
    quantity: 1,
    unitWeight: 10,
  };
}

export function createConsumableLootItem(kind: ConsumableKind, quantity = 1): InventoryItem {
  const def = CONSUMABLE_DEFS[kind];
  return {
    id: nextLootUid(kind),
    category: 'consumable',
    name: def.name,
    subtitle: def.description,
    tier: def.tier,
    quantity,
    unitWeight: def.weight,
    consumableKind: kind,
  };
}

export function createAmmoLootItem(ammoType: AmmoType, quantity?: number): InventoryItem {
  const def = AMMO_DEFS[ammoType];
  return {
    id: nextLootUid('ammo'),
    category: 'ammo',
    name: def.name,
    subtitle: 'Cephane',
    tier: ammoType === 'heavy_core' ? 3 : ammoType === 'plasma_shell' ? 2 : 1,
    quantity: quantity ?? def.defaultPack,
    unitWeight: def.unitWeight,
    ammoType,
  };
}

export function computeUsedWeight(bagItems: InventoryItem[]): number {
  let total = 0;
  for (const item of bagItems) {
    total += item.unitWeight * item.quantity;
  }
  return Math.round(total * 10) / 10;
}

export function computeAmmoCounts(bagItems: InventoryItem[]): Record<AmmoType, number> {
  const counts: Record<AmmoType, number> = {
    energy_cell: 0,
    plasma_shell: 0,
    heavy_core: 0,
  };
  for (const item of bagItems) {
    if (item.category === 'ammo' && item.ammoType) {
      counts[item.ammoType] += item.quantity;
    }
  }
  return counts;
}

export function computeConsumableCounts(bagItems: InventoryItem[]): Record<ConsumableKind, number> {
  const counts: Record<ConsumableKind, number> = {
    medkit: 0,
    bandage: 0,
    energy_drink: 0,
    adrenaline: 0,
    shield_cell: 0,
    relay_kit: 0,
  };
  for (const item of bagItems) {
    if (item.category === 'consumable' && item.consumableKind) {
      counts[item.consumableKind] += item.quantity;
    }
  }
  return counts;
}

export function createInitialInventoryState(): SerializedInventoryState {
  const arDef = WEAPON_DEFS.ar_pulse;
  return {
    weapons: [
      { uid: nextLootUid('slot1'), weaponId: 'ar_pulse', ammoInMag: arDef.magSize },
      null,
    ],
    activeWeaponSlot: 0,
    helmet: createHelmetGear(1),
    vest: createVestGear(1),
    backpack: createBackpackGear(1),
    shieldCore: createShieldCoreGear(1),
    bagItems: [
      createAmmoLootItem('energy_cell', 120),
      createConsumableLootItem('medkit', 1),
      createConsumableLootItem('bandage', 2),
      createConsumableLootItem('energy_drink', 2),
      createConsumableLootItem('shield_cell', 1),
    ],
  };
}

export function createInitialInventorySnapshot(): InventorySnapshot {
  const init = createInitialInventoryState();
  return {
    weapons: init.weapons,
    activeWeaponSlot: init.activeWeaponSlot,
    reloading: false,
    reloadProgress: 0,
    helmet: init.helmet,
    vest: init.vest,
    backpack: init.backpack,
    shieldCore: init.shieldCore,
    bagItems: init.bagItems,
    usedWeight: computeUsedWeight(init.bagItems),
    maxWeight: init.backpack.maxWeight,
    ammoCounts: computeAmmoCounts(init.bagItems),
    consumableCounts: computeConsumableCounts(init.bagItems),
    nearbyLoot: [],
    nearestLoot: null,
    activeUse: null,
  };
}

export function getTierColorHex(tier: GearTier): number {
  if (tier === 3) return 0xf59e0b; // Legendary amber/gold
  if (tier === 2) return 0x38bdf8; // Tactical sky-cyan
  return 0x94a3b8; // Standard military slate
}

export function getTierBadgeStyle(tier: GearTier): string {
  if (tier === 3) return 'text-amber-300 border-amber-400/50 bg-amber-500/15';
  if (tier === 2) return 'text-sky-300 border-sky-400/50 bg-sky-500/15';
  return 'text-slate-300 border-slate-500/45 bg-slate-700/35';
}
