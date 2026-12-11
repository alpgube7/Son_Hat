import React from 'react';
import {
  ArrowDownToLine,
  Backpack,
  Crosshair,
  HardHat,
  Package,
  Shield,
  ShieldCheck,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import {
  AMMO_DEFS,
  CONSUMABLE_DEFS,
  type InventoryItem,
  WEAPON_DEFS,
} from '../game/inventory';
import type { HudSnapshot } from '../game/types';

interface InventoryModalProps {
  hud: HudSnapshot;
  onClose: () => void;
  onPickupLoot: (lootId: string) => void;
  onUseItem: (itemId: string) => void;
  onEquipItem: (itemId: string) => void;
  onDropItem: (itemId: string) => void;
  onSwitchWeaponSlot: (slot: 0 | 1) => void;
}

const TIER_BORDER: Record<number, string> = {
  1: 'border-slate-600/80',
  2: 'border-sky-400/55',
  3: 'border-amber-400/70',
};

const TIER_TEXT: Record<number, string> = {
  1: 'text-slate-300',
  2: 'text-sky-300',
  3: 'text-amber-300',
};

function getCategoryLabel(item: InventoryItem): string {
  switch (item.category) {
    case 'weapon':
      return 'Silah';
    case 'helmet':
      return 'Kask';
    case 'vest':
      return 'Zırh';
    case 'backpack':
      return 'Çanta';
    case 'shield_core':
      return 'Kalkan Çekirdeği';
    case 'consumable':
      return 'Tüketim';
    case 'ammo':
      return 'Mühimmat';
  }
}

export const InventoryModal: React.FC<InventoryModalProps> = ({
  hud,
  onClose,
  onPickupLoot,
  onUseItem,
  onEquipItem,
  onDropItem,
  onSwitchWeaponSlot,
}) => {
  const { inventory } = hud;
  const weightPct = Math.min(
    100,
    Math.round((inventory.usedWeight / Math.max(1, inventory.maxWeight)) * 100),
  );

  return (
    <div
      className="fixed inset-0 z-40 bg-[#080f1b]/90 flex items-center justify-center p-3 sm:p-5 select-none"
      role="dialog"
      aria-label="Taktik Envanter"
    >
      <div className="w-full max-w-6xl max-h-[90vh] bg-[#0e1726] border border-slate-500/35 rounded-xl flex flex-col overflow-hidden">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-slate-700/80 bg-[#0b1320]">
          <div className="flex items-center gap-3">
            <Backpack className="w-5 h-5 text-sky-400 shrink-0" />
            <div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-white leading-tight">
                Taktik Envanter &amp; Teçhizat
              </h2>
              <p className="text-xs text-slate-400">
                Silah, zırh, kalkan çekirdeği, cephane ve enerji kitlerini yönet · Kapatmak için Tab veya Esc
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden sm:flex items-center gap-3 text-xs font-mono-num text-slate-300">
              <span>
                5.56:{' '}
                <strong className="text-sky-300">{inventory.ammoCounts.energy_cell}</strong>
              </span>
              <span className="text-slate-600">|</span>
              <span>
                12G:{' '}
                <strong className="text-orange-300">{inventory.ammoCounts.plasma_shell}</strong>
              </span>
              <span className="text-slate-600">|</span>
              <span>
                7.62:{' '}
                <strong className="text-amber-300">{inventory.ammoCounts.heavy_core}</strong>
              </span>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Envanteri kapat"
              className="h-9 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
              Kapat
            </button>
          </div>
        </div>

        {/* 3-Column PUBG Tactical Layout */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-800 overflow-y-auto lg:overflow-hidden">
          {/* COLUMN 1: Nearby Ground Loot */}
          <section className="lg:col-span-4 flex flex-col min-h-0 p-4 bg-[#0b1220]">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Package className="w-4 h-4 text-amber-300" />
                <h3 className="font-display text-sm font-bold text-slate-100 uppercase tracking-wide">
                  Yakındakiler
                </h3>
              </div>
              <span className="font-mono-num text-xs text-slate-400">
                {inventory.nearbyLoot.length} Öğe
              </span>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {inventory.nearbyLoot.length === 0 ? (
                <div className="border border-dashed border-slate-700/80 rounded-lg p-5 text-center text-xs text-slate-400">
                  Yakınında toplanabilir ganimet yok. Düşmanlardan düşen sandıklara veya altın hava ikmaline yaklaş.
                </div>
              ) : (
                inventory.nearbyLoot.map((loot) => (
                  <div
                    key={loot.id}
                    className={`rounded-lg border p-2.5 bg-[#101a2c] flex items-center justify-between gap-2.5 ${
                      loot.isAirdrop
                        ? 'border-amber-400/75 bg-amber-500/10'
                        : TIER_BORDER[loot.item.tier] || 'border-slate-700'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-[10px] font-mono-num font-bold uppercase ${
                            TIER_TEXT[loot.item.tier] || 'text-slate-300'
                          }`}
                        >
                          Sv.{loot.item.tier} {getCategoryLabel(loot.item)}
                        </span>
                        {loot.isAirdrop && (
                          <span className="text-[10px] font-semibold text-amber-300">
                            · Hava İkmali
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-semibold text-white truncate mt-0.5">
                        {loot.item.name}
                        {loot.item.quantity > 1 && (
                          <span className="font-mono-num text-sky-300 ml-1">
                            ×{loot.item.quantity}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {loot.item.subtitle} · {loot.distance.toFixed(1)}m
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onPickupLoot(loot.id)}
                      className="shrink-0 px-3 py-1.5 rounded-md bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-xs flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <ArrowDownToLine className="w-3.5 h-3.5" />
                      Al
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* COLUMN 2: Backpack Items & Weight Gauge */}
          <section className="lg:col-span-4 flex flex-col min-h-0 p-4 bg-[#0e1726]">
            <div className="mb-3 space-y-1.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Backpack className="w-4 h-4 text-sky-300" />
                  <h3 className="font-display text-sm font-bold text-slate-100 uppercase tracking-wide">
                    {inventory.backpack.name}
                  </h3>
                </div>
                <span className="font-mono-num text-xs text-slate-300">
                  {Math.round(inventory.usedWeight)} / {inventory.maxWeight}
                </span>
              </div>
              <div className="w-full h-2 bg-slate-800 rounded-xs overflow-hidden">
                <div
                  style={{ width: `${weightPct}%` }}
                  className={`h-full transition-[width] duration-150 ${
                    weightPct >= 90 ? 'bg-rose-500' : weightPct >= 70 ? 'bg-amber-400' : 'bg-sky-400'
                  }`}
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {inventory.bagItems.length === 0 ? (
                <div className="border border-dashed border-slate-700/80 rounded-lg p-5 text-center text-xs text-slate-400">
                  Çanta boş. Sahadan mermi, enerji içeceği ve ilk yardım kitleri topla.
                </div>
              ) : (
                inventory.bagItems.map((item) => {
                  const isConsumable = item.category === 'consumable';
                  const isEquippable =
                    item.category === 'weapon' ||
                    item.category === 'helmet' ||
                    item.category === 'vest' ||
                    item.category === 'backpack' ||
                    item.category === 'shield_core';
                  const consumableDef = item.consumableKind
                    ? CONSUMABLE_DEFS[item.consumableKind]
                    : null;
                  const ammoDef = item.ammoType ? AMMO_DEFS[item.ammoType] : null;
                  const totalWeight = Math.round(item.unitWeight * item.quantity);

                  return (
                    <div
                      key={item.id}
                      className={`rounded-lg border p-2.5 bg-[#121e33] flex items-center justify-between gap-2 ${
                        TIER_BORDER[item.tier] || 'border-slate-700'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-2 h-2 rounded-xs shrink-0"
                            style={{
                              backgroundColor:
                                consumableDef?.cssColor ||
                                ammoDef?.cssColor ||
                                (item.tier === 3
                                  ? '#facc15'
                                  : item.tier === 2
                                    ? '#38bdf8'
                                    : '#94a3b8'),
                            }}
                          />
                          <span className="text-xs font-semibold text-white truncate">
                            {item.name}
                          </span>
                          <span className="font-mono-num text-xs font-bold text-sky-300 shrink-0">
                            ×{item.quantity}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 truncate mt-0.5">
                          {consumableDef ? consumableDef.description : item.subtitle} ·{' '}
                          <span className="font-mono-num">{totalWeight}kg</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {isConsumable && (
                          <button
                            type="button"
                            onClick={() => onUseItem(item.id)}
                            className="px-2.5 py-1.5 rounded-md bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs transition-colors cursor-pointer"
                          >
                            Kullan
                          </button>
                        )}
                        {isEquippable && (
                          <button
                            type="button"
                            onClick={() => onEquipItem(item.id)}
                            className="px-2.5 py-1.5 rounded-md bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-xs transition-colors cursor-pointer"
                          >
                            Kuşan
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDropItem(item.id)}
                          aria-label={`${item.name} bırak`}
                          title="Yere bırak"
                          className="w-7 h-7 rounded-md bg-slate-800 hover:bg-rose-500/25 border border-slate-700 hover:border-rose-400/45 text-slate-300 hover:text-rose-200 flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* COLUMN 3: Equipped Gear & Weapon Slots 1-2 */}
          <section className="lg:col-span-4 flex flex-col min-h-0 p-4 bg-[#0b1322] space-y-4 overflow-y-auto">
            {/* Weapons 1 & 2 */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Crosshair className="w-4 h-4 text-amber-300" />
                  <h3 className="font-display text-sm font-bold text-slate-100 uppercase tracking-wide">
                    Silah Yuvaları (1 / 2)
                  </h3>
                </div>
                <span className="text-[11px] text-slate-400">Tıkla: Aktif Et</span>
              </div>

              {([0, 1] as const).map((slotIdx) => {
                const inst = inventory.weapons[slotIdx];
                const isActive = inventory.activeWeaponSlot === slotIdx;
                const def = inst ? WEAPON_DEFS[inst.weaponId] : null;
                const ammoDef = def ? AMMO_DEFS[def.ammoType] : null;
                const reserve = def ? inventory.ammoCounts[def.ammoType] : 0;

                return (
                  <button
                    key={slotIdx}
                    type="button"
                    onClick={() => inst && onSwitchWeaponSlot(slotIdx)}
                    disabled={!inst}
                    className={`w-full text-left rounded-lg border p-3 transition-colors ${
                      isActive && inst
                        ? 'bg-[#13233b] border-sky-400 cursor-pointer'
                        : inst
                          ? 'bg-[#101a2c] border-slate-700 hover:border-slate-500 cursor-pointer'
                          : 'bg-[#0b1220] border-dashed border-slate-800 cursor-default'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-num text-[11px] font-bold text-sky-300">
                        YUVA {slotIdx + 1} {isActive && inst ? '· AKTİF' : ''}
                      </span>
                      {def && (
                        <span className={`font-mono-num text-[11px] font-semibold ${TIER_TEXT[def.tier]}`}>
                          Sv.{def.tier} · {def.classLabel}
                        </span>
                      )}
                    </div>

                    {inst && def && ammoDef ? (
                      <div className="mt-1.5 space-y-1.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-display text-sm font-bold text-white">
                            {def.name}
                          </span>
                          <span className="font-mono-num text-sm font-bold text-amber-300">
                            {inst.ammoInMag} / {reserve}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono-num">
                          <span>
                            Hasar: {def.damage}
                            {def.pellets > 1 ? `×${def.pellets}` : ''}
                          </span>
                          <span>Mühimmat: {ammoDef.shortName}</span>
                          <span>Şarjör: {def.magSize}</span>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-1.5 text-xs text-slate-500">
                        Boş silah yuvası — sahadan ikinci silah topla
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Armor, Backpack & Shield Core */}
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <h3 className="font-display text-sm font-bold text-slate-100 uppercase tracking-wide">
                  Zırh &amp; Koruma Teçhizatı
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
                {/* Helmet */}
                <div className="rounded-lg border border-slate-700/80 bg-[#101a2c] p-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 font-semibold text-slate-100">
                      <HardHat className="w-3.5 h-3.5 text-sky-300" />
                      {inventory.helmet ? inventory.helmet.name : 'Kask Yok'}
                    </span>
                    <span className="font-mono-num text-[11px] text-emerald-300">
                      {inventory.helmet
                        ? `-%${Math.round(inventory.helmet.reduction * 100)} Hasar`
                        : '%0'}
                    </span>
                  </div>
                  {inventory.helmet && (
                    <div className="mt-1.5 space-y-1">
                      <div className="w-full h-1.5 bg-slate-800 rounded-xs overflow-hidden">
                        <div
                          style={{
                            width: `${Math.round(
                              (inventory.helmet.durability / inventory.helmet.maxDurability) * 100,
                            )}%`,
                          }}
                          className="h-full bg-sky-400"
                        />
                      </div>
                      <div className="text-[10px] font-mono-num text-slate-400 text-right">
                        Dayanıklılık: {Math.round(inventory.helmet.durability)}/
                        {inventory.helmet.maxDurability}
                      </div>
                    </div>
                  )}
                </div>

                {/* Armored Vest */}
                <div className="rounded-lg border border-slate-700/80 bg-[#101a2c] p-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 font-semibold text-slate-100">
                      <Shield className="w-3.5 h-3.5 text-amber-300" />
                      {inventory.vest ? inventory.vest.name : 'Zırh Yeleği Yok'}
                    </span>
                    <span className="font-mono-num text-[11px] text-emerald-300">
                      {inventory.vest
                        ? `-%${Math.round(inventory.vest.reduction * 100)} Hasar`
                        : '%0'}
                    </span>
                  </div>
                  {inventory.vest && (
                    <div className="mt-1.5 space-y-1">
                      <div className="w-full h-1.5 bg-slate-800 rounded-xs overflow-hidden">
                        <div
                          style={{
                            width: `${Math.round(
                              (inventory.vest.durability / inventory.vest.maxDurability) * 100,
                            )}%`,
                          }}
                          className="h-full bg-amber-400"
                        />
                      </div>
                      <div className="text-[10px] font-mono-num text-slate-400 text-right">
                        Dayanıklılık: {Math.round(inventory.vest.durability)}/
                        {inventory.vest.maxDurability}
                      </div>
                    </div>
                  )}
                </div>

                {/* Shield Core */}
                <div className="rounded-lg border border-slate-700/80 bg-[#101a2c] p-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                      <Zap className="w-3.5 h-3.5 text-cyan-300" />
                      {inventory.shieldCore.name}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 font-mono-num">
                      +{inventory.shieldCore.bonusMaxShield} Kalkan · ×
                      {inventory.shieldCore.regenMult.toFixed(2)} Dolum
                    </div>
                  </div>
                  <span className={`font-mono-num text-xs font-bold ${TIER_TEXT[inventory.shieldCore.tier]}`}>
                    Sv.{inventory.shieldCore.tier}
                  </span>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
