import type { AchievementId } from './achievements';

export type WeaponSkinId =
  | 'sector_classic'
  | 'obsidian_crimson'
  | 'arctic_titanium'
  | 'solar_gold'
  | 'emerald_viper'
  | 'nebula_violet'
  | 'chrome_plasma';

export type BulletEffectId =
  | 'cyan_pulse'
  | 'crimson_rail'
  | 'solar_lance'
  | 'emerald_arc'
  | 'void_helix'
  | 'supernova_burst';

export type ShieldStyleId =
  | 'aegis_cyan'
  | 'emerald_barrier'
  | 'solar_aegis'
  | 'amethyst_ward'
  | 'prism_aegis';

export interface WeaponLoadout {
  skinId: WeaponSkinId;
  effectId: BulletEffectId;
  shieldStyleId: ShieldStyleId;
}

export interface WeaponSkinPreset {
  id: WeaponSkinId;
  name: string;
  finishLabel: string;
  frameHex: number;
  shroudHex: number;
  accentHex: number;
  coilHex: number;
  coilEmissiveHex: number;
  metalness: number;
  roughness: number;
  swatches: [string, string, string];
  unlockAchievementId?: AchievementId;
}

export interface BulletEffectPreset {
  id: BulletEffectId;
  name: string;
  description: string;
  beamHex: number;
  outerGlowHex: number;
  flashRingHex: number;
  flashCoreHex: number;
  sparkHex: number;
  boltLength: number;
  boltRadius: number;
  hasHaloRing: boolean;
  soundPitchMult: number;
  cssColor: string;
  cssGlow: string;
  unlockAchievementId?: AchievementId;
}

export interface ShieldStylePreset {
  id: ShieldStyleId;
  name: string;
  description: string;
  domeHex: number;
  wireHex: number;
  ringHex: number;
  cssColor: string;
  cssBarClass: string;
  unlockAchievementId?: AchievementId;
}

export const DEFAULT_LOADOUT: WeaponLoadout = {
  skinId: 'sector_classic',
  effectId: 'cyan_pulse',
  shieldStyleId: 'aegis_cyan',
};

export const WEAPON_SKINS: WeaponSkinPreset[] = [
  {
    id: 'sector_classic',
    name: 'Sektör Standart',
    finishLabel: 'Mat Çelik · Krem Zırh',
    frameHex: 0x323b4a,
    shroudHex: 0xe3ded1,
    accentHex: 0xe87c24,
    coilHex: 0x7ef6ff,
    coilEmissiveHex: 0x20e2ff,
    metalness: 0.64,
    roughness: 0.36,
    swatches: ['#323b4a', '#e3ded1', '#20e2ff'],
  },
  {
    id: 'obsidian_crimson',
    name: 'Kızıl Karbon',
    finishLabel: 'Karbon Siyah · Kırmızı Alaşım',
    frameHex: 0x181b22,
    shroudHex: 0xb91c1c,
    accentHex: 0x475569,
    coilHex: 0xff8a80,
    coilEmissiveHex: 0xff2a2a,
    metalness: 0.78,
    roughness: 0.25,
    swatches: ['#181b22', '#b91c1c', '#ff3b30'],
  },
  {
    id: 'arctic_titanium',
    name: 'Buzul Titanyum',
    finishLabel: 'Fırçalanmış Gümüş · Buz Beyazı',
    frameHex: 0x647a94,
    shroudHex: 0xf1f5f9,
    accentHex: 0x0284c7,
    coilHex: 0xbaf2ff,
    coilEmissiveHex: 0x38bdf8,
    metalness: 0.84,
    roughness: 0.2,
    swatches: ['#647a94', '#f1f5f9', '#38bdf8'],
  },
  {
    id: 'solar_gold',
    name: 'Güneş Altını',
    finishLabel: 'Obsidyen · Parlak Altın Kaplama',
    frameHex: 0x231e19,
    shroudHex: 0xeab308,
    accentHex: 0xd97706,
    coilHex: 0xfff3a3,
    coilEmissiveHex: 0xf59e0b,
    metalness: 0.9,
    roughness: 0.18,
    swatches: ['#231e19', '#eab308', '#fde047'],
  },
  {
    id: 'emerald_viper',
    name: 'Zümrüt Öncü',
    finishLabel: 'Koyu Grafit · Zümrüt Kaplama',
    frameHex: 0x1a2c26,
    shroudHex: 0x10b981,
    accentHex: 0x065f46,
    coilHex: 0xa7f3d0,
    coilEmissiveHex: 0x34d399,
    metalness: 0.7,
    roughness: 0.28,
    swatches: ['#1a2c26', '#10b981', '#34d399'],
  },
  {
    id: 'nebula_violet',
    name: 'Nebula Moru',
    finishLabel: 'Derin İndigo · Mor Krom',
    frameHex: 0x241a38,
    shroudHex: 0x7c3aed,
    accentHex: 0xdb2777,
    coilHex: 0xe9d5ff,
    coilEmissiveHex: 0xc084fc,
    metalness: 0.78,
    roughness: 0.22,
    swatches: ['#241a38', '#7c3aed', '#c084fc'],
  },
  {
    id: 'chrome_plasma',
    name: 'Krom Plazma',
    finishLabel: 'Ayna Krom · Platin Parlaklık',
    frameHex: 0x1e293b,
    shroudHex: 0xe2e8f0,
    accentHex: 0x06b6d4,
    coilHex: 0xffffff,
    coilEmissiveHex: 0x38bdf8,
    metalness: 0.96,
    roughness: 0.11,
    swatches: ['#1e293b', '#e2e8f0', '#38bdf8'],
    unlockAchievementId: 'hunter_50',
  },
];

export const BULLET_EFFECTS: BulletEffectPreset[] = [
  {
    id: 'cyan_pulse',
    name: 'Klasik Plazma',
    description: 'Dengeli turkuaz enerji ışını ve mavi kıvılcımlar',
    beamHex: 0x9ef8ff,
    outerGlowHex: 0x22d3ee,
    flashRingHex: 0x62efff,
    flashCoreHex: 0xfff0b2,
    sparkHex: 0x54ecff,
    boltLength: 1.65,
    boltRadius: 0.075,
    hasHaloRing: false,
    soundPitchMult: 1.0,
    cssColor: '#67e8f9',
    cssGlow: '#06b6d4',
  },
  {
    id: 'crimson_rail',
    name: 'Kızıl Ray',
    description: 'Uzun, keskin kızıl lazer hattı ve kor alev kıvılcımı',
    beamHex: 0xffb4b4,
    outerGlowHex: 0xef4444,
    flashRingHex: 0xff4d4d,
    flashCoreHex: 0xffd7b5,
    sparkHex: 0xff5252,
    boltLength: 2.55,
    boltRadius: 0.068,
    hasHaloRing: false,
    soundPitchMult: 0.78,
    cssColor: '#fca5a5',
    cssGlow: '#ef4444',
  },
  {
    id: 'solar_lance',
    name: 'Güneş Mızrağı',
    description: 'Geniş altın enerji mızrağı ve sıcak güneş patlaması',
    beamHex: 0xfff0a6,
    outerGlowHex: 0xf59e0b,
    flashRingHex: 0xfbbf24,
    flashCoreHex: 0xffffff,
    sparkHex: 0xffd452,
    boltLength: 2.15,
    boltRadius: 0.105,
    hasHaloRing: false,
    soundPitchMult: 0.9,
    cssColor: '#fde68a',
    cssGlow: '#f59e0b',
  },
  {
    id: 'emerald_arc',
    name: 'Zümrüt Ark',
    description: 'Çevre halkalı zümrüt iyon atışı ve yüksek frekanslı iz',
    beamHex: 0xa7f3d0,
    outerGlowHex: 0x10b981,
    flashRingHex: 0x34d399,
    flashCoreHex: 0xecfdf5,
    sparkHex: 0x4ade80,
    boltLength: 1.75,
    boltRadius: 0.088,
    hasHaloRing: true,
    soundPitchMult: 1.24,
    cssColor: '#6ee7b7',
    cssGlow: '#10b981',
  },
  {
    id: 'void_helix',
    name: 'Mor Kuantum',
    description: 'Enerji halkalı mor kuantum darbesi ve plazma saçılımı',
    beamHex: 0xf3e8ff,
    outerGlowHex: 0xa855f7,
    flashRingHex: 0xc084fc,
    flashCoreHex: 0xfef08a,
    sparkHex: 0xd8b4fe,
    boltLength: 1.95,
    boltRadius: 0.095,
    hasHaloRing: true,
    soundPitchMult: 1.12,
    cssColor: '#d8b4fe',
    cssGlow: '#9333ea',
  },
  {
    id: 'supernova_burst',
    name: 'Süpernova',
    description: 'Beyaz-altın yüksek enerjili yıldız ışını ve çift halka izi',
    beamHex: 0xffffff,
    outerGlowHex: 0xfbbf24,
    flashRingHex: 0xfffbeb,
    flashCoreHex: 0x38bdf8,
    sparkHex: 0xfef08a,
    boltLength: 2.45,
    boltRadius: 0.112,
    hasHaloRing: true,
    soundPitchMult: 1.32,
    cssColor: '#ffffff',
    cssGlow: '#fbbf24',
    unlockAchievementId: 'no_hp_loss',
  },
];

export const SHIELD_STYLES: ShieldStylePreset[] = [
  {
    id: 'aegis_cyan',
    name: 'Turkuaz Kalkan',
    description: 'Klasik Sektör 07 yüksek yoğunluklu enerji kubbesi',
    domeHex: 0x38bdf8,
    wireHex: 0x7dd3fc,
    ringHex: 0x22d3ee,
    cssColor: '#38bdf8',
    cssBarClass: 'bg-sky-400',
  },
  {
    id: 'emerald_barrier',
    name: 'Zümrüt Bariyer',
    description: 'Biyorezonans zümrüt koruma kalkanı',
    domeHex: 0x10b981,
    wireHex: 0x6ee7b7,
    ringHex: 0x34d399,
    cssColor: '#34d399',
    cssBarClass: 'bg-emerald-400',
  },
  {
    id: 'solar_aegis',
    name: 'Altın Kalkan',
    description: 'Ağır darbelere karşı parlayan altın enerji zırhı',
    domeHex: 0xf59e0b,
    wireHex: 0xfde68a,
    ringHex: 0xfbbf24,
    cssColor: '#fbbf24',
    cssBarClass: 'bg-amber-400',
  },
  {
    id: 'amethyst_ward',
    name: 'Mor Kalkan',
    description: 'Kuantum dalga emici mor enerji kubbesi',
    domeHex: 0xa855f7,
    wireHex: 0xe9d5ff,
    ringHex: 0xc084fc,
    cssColor: '#c084fc',
    cssBarClass: 'bg-violet-400',
  },
  {
    id: 'prism_aegis',
    name: 'Elmas Prizma',
    description: 'Kristal parlaklığında buz-beyaz üst düzey koruma kubbesi',
    domeHex: 0xe0f2fe,
    wireHex: 0xffffff,
    ringHex: 0x67e8f9,
    cssColor: '#e0f2fe',
    cssBarClass: 'bg-sky-200',
    unlockAchievementId: 'shield_master',
  },
];

export function getWeaponSkin(id: WeaponSkinId): WeaponSkinPreset {
  return WEAPON_SKINS.find((s) => s.id === id) || WEAPON_SKINS[0];
}

export function getBulletEffect(id: BulletEffectId): BulletEffectPreset {
  return BULLET_EFFECTS.find((e) => e.id === id) || BULLET_EFFECTS[0];
}

export function getShieldStyle(id: ShieldStyleId): ShieldStylePreset {
  return SHIELD_STYLES.find((s) => s.id === id) || SHIELD_STYLES[0];
}

const LOADOUT_STORAGE_KEY = 'sonhat_weapon_loadout_v1';

export function loadSavedLoadout(): WeaponLoadout {
  try {
    const raw = window.localStorage.getItem(LOADOUT_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_LOADOUT };
    const parsed = JSON.parse(raw) as Partial<WeaponLoadout>;
    const skinId = WEAPON_SKINS.some((s) => s.id === parsed.skinId)
      ? (parsed.skinId as WeaponSkinId)
      : DEFAULT_LOADOUT.skinId;
    const effectId = BULLET_EFFECTS.some((e) => e.id === parsed.effectId)
      ? (parsed.effectId as BulletEffectId)
      : DEFAULT_LOADOUT.effectId;
    const shieldStyleId = SHIELD_STYLES.some((s) => s.id === parsed.shieldStyleId)
      ? (parsed.shieldStyleId as ShieldStyleId)
      : DEFAULT_LOADOUT.shieldStyleId;
    return { skinId, effectId, shieldStyleId };
  } catch {
    return { ...DEFAULT_LOADOUT };
  }
}

export function saveLoadout(loadout: WeaponLoadout): void {
  try {
    window.localStorage.setItem(LOADOUT_STORAGE_KEY, JSON.stringify(loadout));
  } catch {
    // ignore storage errors
  }
}
