import React from 'react';
import {
  Backpack,
  Flame,
  HardHat,
  Heart,
  Home,
  Package,
  Pause,
  Radio,
  RotateCw,
  Shield,
  ShieldAlert,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from 'lucide-react';
import { getShieldStyle } from '../game/customization';
import {
  CONSUMABLE_DEFS,
  type ConsumableKind,
  QUICK_CONSUMABLE_ORDER,
  WEAPON_DEFS,
} from '../game/inventory';
import type { HudSnapshot } from '../game/types';
import { MinimapRadar } from './MinimapRadar';

interface GameHUDProps {
  hud: HudSnapshot;
  onPause: () => void;
  onRequestMainMenu: () => void;
  onToggleMute: () => void;
  onRelayAction: () => void;
  onToggleInventory: () => void;
  onPickupNearestLoot: () => void;
  onSwitchWeaponSlot: (slot: 0 | 1) => void;
  onReload: () => void;
  onQuickConsumable: (kind: ConsumableKind) => void;
}

const SQUAD_COLORS = ['#38bdf8', '#34d399', '#fbbf24', '#f472b6'];

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  onPause,
  onRequestMainMenu,
  onToggleMute,
  onRelayAction,
  onToggleInventory,
  onPickupNearestLoot,
  onSwitchWeaponSlot,
  onReload,
  onQuickConsumable,
}) => {
  const playerPct = Math.max(0, Math.min(100, Math.round((hud.playerHp / hud.playerMaxHp) * 100)));
  const shieldPct = Math.max(
    0,
    Math.min(100, Math.round((hud.playerShield / Math.max(1, hud.playerMaxShield)) * 100)),
  );
  const relayHpPct = Math.max(0, Math.min(100, Math.round((hud.relayHp / hud.relayMaxHp) * 100)));
  const bossPct = Math.max(0, Math.min(100, Math.round((hud.bossHp / hud.bossMaxHp) * 100)));
  const shieldStyle = getShieldStyle(hud.loadout.shieldStyleId);

  const energy = Math.max(0, Math.min(100, Math.round(hud.playerEnergy)));
  // PUBG 4-tier boost bar thresholds: [0..20], [20..60], [60..90], [90..100]
  const energySegs = [
    Math.max(0, Math.min(100, (energy / 20) * 100)),
    Math.max(0, Math.min(100, ((energy - 20) / 40) * 100)),
    Math.max(0, Math.min(100, ((energy - 60) / 30) * 100)),
    Math.max(0, Math.min(100, ((energy - 90) / 10) * 100)),
  ];

  const shieldStateLabel = hud.shieldActive
    ? 'Aktif'
    : hud.shieldBroken
      ? 'Kırıldı'
      : hud.shieldRecharging
        ? 'Doluyor'
        : 'Q / Sağ Tık';

  const relayStatusText =
    hud.relayState === 'CARRIED'
      ? 'Taşınıyor (Ateş Kapalı)'
      : hud.relayState === 'DROPPED'
        ? 'Yerde Bırakıldı'
        : hud.relayState === 'DEPLOYED_B'
          ? hud.inRelayRing
            ? 'B Yuvası · Koruma'
            : 'B Yuvasında Aktif'
          : hud.relayCharge >= 100
            ? 'Şarj Dolu · Taşı'
            : hud.inRelayRing
              ? 'Halka İçinde · Şarj'
              : 'Halka Dışında';

  const { inventory } = hud;
  const activeUsePct = inventory.activeUse
    ? Math.min(
        100,
        Math.round((inventory.activeUse.elapsed / Math.max(0.1, inventory.activeUse.duration)) * 100),
      )
    : 0;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3.5 sm:p-5">
      {/* Health damage screen vignette */}
      {hud.damageFlash > 0.02 && (
        <div
          style={{
            opacity: Math.min(0.65, hud.damageFlash * 0.65),
            boxShadow: 'inset 0 0 90px 26px rgba(239, 68, 68, 0.82)',
          }}
          className="pointer-events-none fixed inset-0 transition-opacity duration-75"
        />
      )}

      {/* Shield absorb / active dome shimmer */}
      {(hud.shieldFlash > 0.02 || hud.shieldActive) && (
        <div
          style={{
            opacity: Math.min(0.55, hud.shieldFlash * 0.5 + (hud.shieldActive ? 0.16 : 0)),
            boxShadow: `inset 0 0 76px 18px ${shieldStyle.cssColor}`,
          }}
          className="pointer-events-none fixed inset-0 transition-opacity duration-75"
        />
      )}

      {/* TOP ROW: Mission & Squad (Left) + Minimap & Controls (Right) */}
      <div className="flex items-start justify-between gap-3">
        {/* Top-Left Mission Objective + Co-op Squad Strip */}
        <div className="space-y-2 max-w-sm">
          <div className="bg-[#0e1624]/88 border border-slate-400/20 rounded-lg px-3.5 py-2.5">
            <div className="flex items-center gap-2 text-[11px] text-slate-300 font-medium mb-0.5">
              <span className="font-mono-num text-sky-300 font-semibold">
                Bölüm {hud.levelIndex}/{hud.totalLevels}
              </span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span className="truncate">{hud.levelName}</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-sky-300 font-medium">
              <span className="font-display font-semibold tracking-wide">
                {hud.bossActive ? 'Final · Boss Savaşı' : `Kısım ${hud.waveNumber}/${hud.totalWaves}`}
              </span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span className="text-slate-300 font-mono-num">
                Kalan: {hud.enemiesRemaining}
              </span>
            </div>
            <div className="font-display text-sm sm:text-base font-bold text-slate-50 leading-tight mt-0.5">
              {hud.objectiveTitle}
            </div>
            <p className="text-[11px] text-slate-300 mt-0.5 leading-snug">
              {hud.objectiveDetail}
            </p>

            {/* Active Difficulty / Squad Banner */}
            {(hud.multiplayerActive || hud.squadCount > 1) && (
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono-num text-amber-300 mt-1.5 pt-1 border-t border-slate-700/60">
                <span className="flex items-center gap-1 font-semibold">
                  <Flame className="w-3.5 h-3.5 shrink-0" />
                  {hud.difficultyLabel}
                </span>
                {hud.roomCode && (
                  <span className="text-sky-300 font-bold">#{hud.roomCode}</span>
                )}
              </div>
            )}

            {hud.activeStationsCount > 0 && (
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300 mt-1.5 pt-1 border-t border-slate-700/60">
                <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>Can &amp; Güç Noktası Aktif ({hud.activeStationsCount})</span>
              </div>
            )}
          </div>

          {/* 4-Player Co-op Squadmates Telemetry */}
          {hud.squadMembers.length > 0 && (
            <div className="bg-[#0b1322]/88 border border-slate-400/20 rounded-lg px-3 py-2 space-y-1.5">
              <div className="flex items-center gap-1.5 text-[10px] font-bold text-sky-300 uppercase tracking-wider">
                <Users className="w-3 h-3" />
                Takım Arkadaşları ({hud.squadCount}/4)
              </div>
              {hud.squadMembers.map((m) => {
                const hpPct = Math.max(0, Math.min(100, Math.round((m.hp / Math.max(1, m.maxHp)) * 100)));
                const color = SQUAD_COLORS[m.slotIndex % SQUAD_COLORS.length];
                return (
                  <div key={m.uid} className="space-y-0.5">
                    <div className="flex items-center justify-between text-[11px] gap-2">
                      <span className="flex items-center gap-1.5 truncate font-medium text-slate-100">
                        <span
                          className="w-2 h-2 rounded-xs shrink-0"
                          style={{ backgroundColor: color }}
                        />
                        <span className="truncate">{m.displayName}</span>
                        <span className="font-mono-num text-[10px] text-slate-400">
                          Sv.{m.level}
                        </span>
                      </span>
                      <span className="font-mono-num text-[10px] text-slate-300 shrink-0">
                        {m.alive ? `${Math.round(m.hp)} HP` : 'Düştü'}
                      </span>
                    </div>
                    <div className="w-full h-1 bg-slate-800 rounded-xs overflow-hidden">
                      <div
                        style={{ width: `${hpPct}%`, backgroundColor: m.alive ? color : '#64748b' }}
                        className="h-full transition-[width] duration-100"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Top-Right Controls + Tactical Minimap */}
        <div className="flex flex-col items-end gap-2 shrink-0">
          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleInventory}
              aria-label="Taktik envanteri aç"
              className="h-9 px-3 rounded-lg bg-[#0e1624]/90 border border-amber-400/40 text-amber-200 hover:bg-[#1a263b] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Backpack className="w-4 h-4 text-amber-300" />
              <span className="hidden sm:inline">Çanta</span>
              <span className="font-mono-num text-[10px] text-slate-300 hidden md:inline">[Tab]</span>
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={hud.muted ? 'Sesi aç' : 'Sesi kapat'}
              className="w-9 h-9 rounded-lg bg-[#0e1624]/88 border border-slate-400/25 text-slate-200 hover:bg-[#1a263b] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onPause}
              aria-label="Oyunu duraklat"
              className="h-9 px-3 rounded-lg bg-[#0e1624]/88 border border-slate-400/25 text-slate-100 hover:bg-[#1a263b] text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Pause className="w-4 h-4" />
              <span className="hidden sm:inline">Duraklat</span>
            </button>
            <button
              type="button"
              onClick={onRequestMainMenu}
              aria-label="Ana menüye çıkış"
              className="h-9 px-3 rounded-lg bg-[#0e1624]/88 border border-slate-400/25 text-slate-100 hover:bg-[#1a263b] hover:border-sky-400/45 text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Home className="w-4 h-4 text-sky-300" />
              <span className="hidden sm:inline">Menü</span>
            </button>
          </div>

          <div className="hidden sm:block">
            <MinimapRadar hud={hud} />
          </div>
        </div>
      </div>

      {/* Boss Bar (Top-Center) */}
      {hud.bossActive && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 w-[min(420px,50vw)] bg-[#0e1624]/92 border border-rose-400/35 rounded-lg px-4 py-2.5">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="font-display font-bold text-rose-200">{hud.bossName}</span>
            <span
              className={`font-semibold ${
                hud.bossCoreOpen ? 'text-amber-300' : 'text-slate-300'
              }`}
            >
              {hud.bossCoreOpen
                ? 'Çekirdek Açık · Vur!'
                : hud.bossState === 'TELEGRAPH'
                  ? 'Darbe Hazırlanıyor'
                  : 'Zırh Kapalı'}
            </span>
          </div>
          <div className="w-full h-2.5 bg-slate-800 rounded-xs overflow-hidden">
            <div
              style={{ width: `${bossPct}%` }}
              className={`h-full transition-[width] duration-100 ${
                hud.bossCoreOpen ? 'bg-amber-400' : 'bg-rose-500'
              }`}
            />
          </div>
        </div>
      )}

      {/* Center Reticle + Hitmarker + Cast Bar + Prompts */}
      <div className="pointer-events-none fixed inset-0 flex items-center justify-center">
        <div className="relative flex items-center justify-center">
          {hud.canFire ? (
            <div className="relative w-7 h-7 flex items-center justify-center">
              <span className="absolute w-2 h-0.5 bg-white/90 -left-0.5" />
              <span className="absolute w-2 h-0.5 bg-white/90 -right-0.5" />
              <span className="absolute h-2 w-0.5 bg-white/90 -top-0.5" />
              <span className="absolute h-2 w-0.5 bg-white/90 -bottom-0.5" />
              <span className="w-1 h-1 bg-sky-300" />
            </div>
          ) : (
            <div className="w-8 h-8 rounded-lg border-2 border-dashed border-sky-300/75 flex items-center justify-center">
              <Radio className="w-3.5 h-3.5 text-sky-300" />
            </div>
          )}

          {hud.hitMarkerTimer > 0 && (
            <div className="absolute inset-0 flex items-center justify-center">
              <div
                className={`w-5 h-5 border-2 rotate-45 ${
                  hud.hitMarkerCrit ? 'border-amber-300 scale-110' : 'border-white'
                }`}
              />
            </div>
          )}
        </div>

        {/* Dynamic Event Banner */}
        {hud.statusBanner && (
          <div className="fixed top-20 left-1/2 -translate-x-1/2 bg-[#0e1624]/90 border border-sky-400/30 rounded-lg px-4 py-2 text-xs sm:text-sm font-medium text-slate-100 text-center max-w-lg">
            {hud.statusBanner}
          </div>
        )}

        {/* Active Consumable Cast Bar */}
        {inventory.activeUse && (
          <div className="fixed bottom-48 left-1/2 -translate-x-1/2 w-56 bg-[#0b1322]/94 border border-emerald-400/55 rounded-lg px-3.5 py-2 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-emerald-300">{inventory.activeUse.label}</span>
              <span className="font-mono-num text-slate-200">
                {(inventory.activeUse.duration - inventory.activeUse.elapsed).toFixed(1)}sn
              </span>
            </div>
            <div className="w-full h-1.5 bg-slate-800 rounded-xs overflow-hidden">
              <div
                style={{ width: `${activeUsePct}%` }}
                className="h-full bg-emerald-400 transition-[width] duration-75"
              />
            </div>
          </div>
        )}

        {/* Contextual Action Prompts Stack (Relay [E] and Ground Loot [F]) */}
        <div className="fixed bottom-40 sm:bottom-36 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2">
          {inventory.nearestLoot && (
            <button
              type="button"
              onClick={onPickupNearestLoot}
              className={`pointer-events-auto px-4 py-2 rounded-lg border text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                inventory.nearestLoot.isAirdrop
                  ? 'bg-[#1d170b]/94 border-amber-400/80 hover:bg-[#2a2110] text-amber-100'
                  : 'bg-[#0f1c30]/94 border-amber-400/60 hover:bg-[#172b47] text-slate-50'
              }`}
            >
              <span className="font-mono-num bg-amber-400 text-slate-950 font-bold px-1.5 py-0.5 rounded text-xs">
                F
              </span>
              <Package className="w-3.5 h-3.5 text-amber-300" />
              <span>
                Al: {inventory.nearestLoot.item.name}
                {inventory.nearestLoot.item.quantity > 1
                  ? ` ×${inventory.nearestLoot.item.quantity}`
                  : ''}
              </span>
            </button>
          )}

          {hud.relayPrompt !== 'NONE' && (
            <button
              type="button"
              onClick={onRelayAction}
              className="pointer-events-auto bg-[#0f1c30]/94 border border-sky-400/65 hover:bg-[#172b47] text-slate-50 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer"
            >
              <span className="font-mono-num bg-sky-400 text-slate-950 font-bold px-1.5 py-0.5 rounded text-xs">
                E
              </span>
              <span>{hud.relayPromptHint}</span>
            </button>
          )}
        </div>
      </div>

      {/* BOTTOM ROW: Relay Telemetry (Left) + PUBG Vitals & Armor (Center) + Weapons & Quick Consumables (Right) */}
      <div className="flex items-end justify-between gap-3">
        {/* Bottom-Left: Relay Integrity & Charge */}
        <div
          className={`bg-[#0e1624]/88 border border-slate-400/20 rounded-lg px-3.5 py-2.5 w-60 sm:w-64 space-y-2 ${
            hud.isTouchDevice ? 'mb-36 sm:mb-32' : ''
          }`}
        >
          <div>
            <div className="flex items-center justify-between text-[11px] mb-1">
              <span className="flex items-center gap-1.5 font-semibold text-slate-100">
                <Shield className="w-3.5 h-3.5 text-sky-400" />
                Röle Bütünlüğü
              </span>
              <span className="font-mono-num text-slate-200">
                {hud.relayHp}/{hud.relayMaxHp}
              </span>
            </div>
            <div className="w-full h-1.5 bg-slate-800 rounded-xs overflow-hidden">
              <div
                style={{ width: `${relayHpPct}%` }}
                className={`h-full transition-[width] duration-100 ${
                  relayHpPct <= 35 ? 'bg-amber-400' : 'bg-sky-400'
                }`}
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-[11px] mb-1">
              <span className="flex items-center gap-1.5 font-semibold text-slate-100">
                <Zap className="w-3.5 h-3.5 text-cyan-300" />
                Röle Şarjı
              </span>
              <span className="font-mono-num text-cyan-200 font-semibold">%{hud.relayCharge}</span>
            </div>
            <div className="w-full h-1.5 bg-slate-800 rounded-xs overflow-hidden">
              <div
                style={{ width: `${hud.relayCharge}%` }}
                className={`h-full transition-[width] duration-100 ${
                  hud.relayCharge >= 100 ? 'bg-emerald-300' : 'bg-cyan-400'
                }`}
              />
            </div>
            <div className="flex items-center justify-between text-[10px] text-slate-300 mt-1 gap-1.5">
              <span className="truncate">{relayStatusText}</span>
              <span className="flex items-center gap-1.5 shrink-0 font-mono-num">
                <span className="text-amber-300 font-semibold">G:{hud.powerLevel}</span>
                <span className="text-slate-600">·</span>
                <span className="flex items-center gap-0.5">
                  <Wind className="w-3 h-3 text-sky-300" />
                  {hud.canDash ? 'Hazır' : '...'}
                </span>
              </span>
            </div>
          </div>
        </div>

        {/* Bottom-Center: PUBG-Style Vitals Cluster (Energy Boost + HP + Shield + Armor Icons) */}
        <div
          className={`hidden md:block bg-[#0e1624]/90 border border-slate-400/25 rounded-lg px-4 py-2.5 w-[360px] space-y-2 ${
            hud.isTouchDevice ? 'mb-36' : ''
          }`}
        >
          {/* PUBG 4-Segment Energy/Boost Gauge */}
          <div>
            <div className="flex items-center justify-between text-[10px] mb-1">
              <span className="font-semibold text-amber-300 uppercase tracking-wide flex items-center gap-1.5">
                Enerji Takviyesi
                {hud.energySpeedBoost && (
                  <span className="text-emerald-300 font-mono-num">· Hız +%12</span>
                )}
              </span>
              <span className="font-mono-num text-amber-200">{energy}/100</span>
            </div>
            <div className="grid grid-cols-10 gap-1">
              <div className="col-span-2 h-1.5 bg-slate-800 rounded-xs overflow-hidden">
                <div style={{ width: `${energySegs[0]}%` }} className="h-full bg-amber-400" />
              </div>
              <div className="col-span-4 h-1.5 bg-slate-800 rounded-xs overflow-hidden">
                <div style={{ width: `${energySegs[1]}%` }} className="h-full bg-amber-400" />
              </div>
              <div className="col-span-3 h-1.5 bg-slate-800 rounded-xs overflow-hidden">
                <div style={{ width: `${energySegs[2]}%` }} className="h-full bg-orange-400" />
              </div>
              <div className="col-span-1 h-1.5 bg-slate-800 rounded-xs overflow-hidden">
                <div style={{ width: `${energySegs[3]}%` }} className="h-full bg-orange-500" />
              </div>
            </div>
          </div>

          {/* Player Health Bar */}
          <div>
            <div className="flex items-center justify-between text-[11px] mb-1">
              <span className="flex items-center gap-1.5 font-semibold text-slate-100">
                <Heart className="w-3.5 h-3.5 text-emerald-400" />
                Can
              </span>
              <span className="font-mono-num text-slate-100 font-semibold">
                {hud.playerHp} / {hud.playerMaxHp}
              </span>
            </div>
            <div className="w-full h-2.5 bg-slate-800 rounded-xs overflow-hidden">
              <div
                style={{ width: `${playerPct}%` }}
                className={`h-full transition-[width] duration-100 ${
                  playerPct <= 30 ? 'bg-rose-500' : 'bg-emerald-400'
                }`}
              />
            </div>
          </div>

          {/* Personal Energy Shield */}
          <div>
            <div className="flex items-center justify-between text-[11px] mb-1">
              <span className="flex items-center gap-1.5 font-semibold text-slate-100">
                <ShieldAlert className="w-3.5 h-3.5" style={{ color: shieldStyle.cssColor }} />
                Kalkan
              </span>
              <span className="font-mono-num text-slate-200 text-[11px]">
                <span className={hud.shieldActive ? 'text-sky-300 font-semibold' : 'text-slate-400'}>
                  {shieldStateLabel}
                </span>
                {' · '}
                {hud.playerShield}/{hud.playerMaxShield}
              </span>
            </div>
            <div className="w-full h-2 bg-slate-800 rounded-xs overflow-hidden">
              <div
                style={{
                  width: `${shieldPct}%`,
                  backgroundColor: hud.shieldBroken ? '#94a3b8' : shieldStyle.cssColor,
                }}
                className="h-full transition-[width] duration-100"
              />
            </div>
          </div>

          {/* Inline PUBG Armor / Backpack / Shield Core Strip */}
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-700/60 text-[10px] font-mono-num text-slate-300">
            <span className="flex items-center gap-1">
              <HardHat className="w-3 h-3 text-sky-300" />
              {inventory.helmet
                ? `Kask Sv.${inventory.helmet.tier} (${Math.round(
                    (inventory.helmet.durability / inventory.helmet.maxDurability) * 100,
                  )}%)`
                : 'Kask -'}
            </span>
            <span className="flex items-center gap-1">
              <Shield className="w-3 h-3 text-amber-300" />
              {inventory.vest
                ? `Zırh Sv.${inventory.vest.tier} (${Math.round(
                    (inventory.vest.durability / inventory.vest.maxDurability) * 100,
                  )}%)`
                : 'Zırh -'}
            </span>
            <span className="flex items-center gap-1">
              <Backpack className="w-3 h-3 text-emerald-300" />
              Sv.{inventory.backpack.tier} ({Math.round(inventory.usedWeight)}/{inventory.maxWeight})
            </span>
          </div>
        </div>

        {/* Bottom-Right: Weapon Slots 1-2 + Reload + Quick Consumables (4-8) */}
        {!hud.isTouchDevice && (
          <div className="pointer-events-auto flex flex-col items-end gap-2">
            {/* Quick Consumables Bar (4-8) */}
            <div className="flex items-center gap-1.5 bg-[#0e1624]/88 border border-slate-400/20 rounded-lg p-1.5">
              {QUICK_CONSUMABLE_ORDER.map((kind) => {
                const def = CONSUMABLE_DEFS[kind];
                const count = inventory.consumableCounts[kind] || 0;
                return (
                  <button
                    key={kind}
                    type="button"
                    disabled={count <= 0}
                    onClick={() => onQuickConsumable(kind)}
                    title={`${def.name} (${def.hotkey}) · ${def.description}`}
                    className={`relative px-2 py-1 rounded border text-left transition-colors min-w-[54px] ${
                      count > 0
                        ? 'bg-[#121e33] border-slate-600/80 hover:border-sky-400 text-slate-100 cursor-pointer'
                        : 'bg-[#0b111d] border-slate-800 text-slate-600 cursor-default'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono-num">
                      <span style={{ color: count > 0 ? def.cssColor : undefined }} className="font-bold">
                        {def.hotkey}
                      </span>
                      <span className="font-bold">×{count}</span>
                    </div>
                    <div className="text-[10px] truncate mt-0.5">{def.shortName}</div>
                  </button>
                );
              })}
            </div>

            {/* Weapon Slots 1 & 2 */}
            <div className="flex items-stretch gap-2">
              {([0, 1] as const).map((slotIdx) => {
                const inst = inventory.weapons[slotIdx];
                const isActive = inventory.activeWeaponSlot === slotIdx;
                const def = inst ? WEAPON_DEFS[inst.weaponId] : null;
                const reserve = def ? inventory.ammoCounts[def.ammoType] : 0;

                return (
                  <button
                    key={slotIdx}
                    type="button"
                    disabled={!inst}
                    onClick={() => inst && onSwitchWeaponSlot(slotIdx)}
                    className={`w-40 rounded-lg border px-3 py-2 text-left transition-colors ${
                      isActive && inst
                        ? 'bg-[#132238]/94 border-sky-400 cursor-pointer'
                        : inst
                          ? 'bg-[#0e1624]/86 border-slate-600/70 hover:border-slate-400 cursor-pointer'
                          : 'bg-[#0b1220]/70 border-slate-800 cursor-default'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono-num">
                      <span className={isActive ? 'text-sky-300 font-bold' : 'text-slate-400'}>
                        [{slotIdx + 1}] {def ? def.shortName : 'BOŞ'}
                      </span>
                      {def && <span className="text-slate-400">Sv.{def.tier}</span>}
                    </div>
                    {inst && def ? (
                      <div className="mt-1">
                        <div className="flex items-baseline justify-between">
                          <span className="font-mono-num text-base font-bold text-white">
                            {inst.ammoInMag}
                            <span className="text-xs font-normal text-slate-400">
                              {' '}
                              / {reserve}
                            </span>
                          </span>
                          {isActive && (
                            <span
                              onClick={(e) => {
                                e.stopPropagation();
                                onReload();
                              }}
                              title="Şarjör Değiştir (R)"
                              className="text-[10px] font-mono-num text-amber-300 hover:text-amber-200 flex items-center gap-0.5"
                            >
                              <RotateCw className="w-3 h-3" />R
                            </span>
                          )}
                        </div>
                        {isActive && inventory.reloading && (
                          <div className="w-full h-1 bg-slate-800 rounded-xs overflow-hidden mt-1">
                            <div
                              style={{ width: `${Math.round(inventory.reloadProgress * 100)}%` }}
                              className="h-full bg-amber-400"
                            />
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-500 mt-1">Silah Yok</div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
