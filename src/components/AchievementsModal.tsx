import React from 'react';
import { Award, CheckCircle2, Sparkles, Trophy, X } from 'lucide-react';
import {
  ACHIEVEMENTS,
  type AchievementDefinition,
  type AchievementStore,
  computeAchievementPerks,
} from '../game/achievements';
import type { WeaponLoadout } from '../game/customization';

interface AchievementsModalProps {
  store: AchievementStore;
  loadout: WeaponLoadout;
  onEquipReward: (partial: Partial<WeaponLoadout>) => void;
  onClose: () => void;
}

export const AchievementsModal: React.FC<AchievementsModalProps> = ({
  store,
  loadout,
  onEquipReward,
  onClose,
}) => {
  const unlockedSet = new Set(store.unlockedIds);
  const perks = computeAchievementPerks(store.unlockedIds);

  const activePerkLabels: string[] = [];
  if (perks.bonusMaxHp > 0) activePerkLabels.push(`+${perks.bonusMaxHp} Maks. Can`);
  if (perks.bonusMaxShield > 0) activePerkLabels.push(`+${perks.bonusMaxShield} Maks. Kalkan`);
  if (perks.damageMult > 1) activePerkLabels.push(`+%${Math.round((perks.damageMult - 1) * 100)} Silah Hasarı`);
  if (perks.shieldRegenMult > 1) {
    activePerkLabels.push(`+%${Math.round((perks.shieldRegenMult - 1) * 100)} Kalkan Dolumu`);
  }
  if (perks.dashCooldownMult < 1) {
    activePerkLabels.push(`-%${Math.round((1 - perks.dashCooldownMult) * 100)} Sıyrılma Süresi`);
  }

  const isCosmeticEquipped = (def: AchievementDefinition): boolean => {
    if (def.rewardSkinId) return loadout.skinId === def.rewardSkinId;
    if (def.rewardEffectId) return loadout.effectId === def.rewardEffectId;
    if (def.rewardShieldId) return loadout.shieldStyleId === def.rewardShieldId;
    return false;
  };

  const handleEquip = (def: AchievementDefinition) => {
    if (def.rewardSkinId) onEquipReward({ skinId: def.rewardSkinId });
    else if (def.rewardEffectId) onEquipReward({ effectId: def.rewardEffectId });
    else if (def.rewardShieldId) onEquipReward({ shieldStyleId: def.rewardShieldId });
  };

  return (
    <div className="fixed inset-0 z-40 bg-[#0a101b]/92 flex items-center justify-center p-4 sm:p-6">
      <div className="max-w-4xl w-full max-h-[90vh] bg-[#101929] border border-slate-400/25 rounded-xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 sm:px-6 py-4 border-b border-slate-700/70">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-amber-400/15 border border-amber-400/35 flex items-center justify-center shrink-0">
              <Trophy className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
                Başarımlar ve Ödüller
              </h2>
              <p className="text-xs text-slate-400 mt-0.5 font-mono-num">
                Tamamlanan: {store.unlockedIds.length}/{ACHIEVEMENTS.length} · Yok Edilen Makine: {store.stats.totalKills}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Başarımlar panelini kapat"
            className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Active Permanent Perks Summary */}
        <div className="px-5 sm:px-6 py-3 bg-[#0b1322] border-b border-slate-800 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          <span className="font-semibold text-amber-300 flex items-center gap-1.5 shrink-0">
            <Sparkles className="w-3.5 h-3.5" />
            Aktif Kalıcı Bonuslar:
          </span>
          {activePerkLabels.length > 0 ? (
            <span className="text-slate-200 font-medium">
              {activePerkLabels.join(' · ')}
            </span>
          ) : (
            <span className="text-slate-400">
              Henüz bonus açılmadı — hedefleri tamamladıkça kalıcı güçlendirmeler ve özel kaplamalar kazanırsın.
            </span>
          )}
        </div>

        {/* Achievement Cards Grid */}
        <div className="overflow-y-auto p-5 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {ACHIEVEMENTS.map((def) => {
            const unlocked = unlockedSet.has(def.id);
            const rawProgress = def.getProgress(store.stats);
            const clamped = Math.min(def.target, Math.max(0, rawProgress));
            const pct = Math.round((clamped / def.target) * 100);
            const equipped = unlocked && def.rewardKind === 'cosmetic' && isCosmeticEquipped(def);

            return (
              <div
                key={def.id}
                className={`rounded-lg border p-4 flex flex-col justify-between gap-3 transition-colors ${
                  unlocked
                    ? 'bg-[#122033] border-emerald-400/45'
                    : 'bg-[#0d1523] border-slate-700/80'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-display text-base font-bold text-white leading-snug">
                        {def.title}
                      </div>
                      <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                        {def.description}
                      </p>
                    </div>
                    {unlocked ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <Award className="w-5 h-5 text-slate-500 shrink-0 mt-0.5" />
                    )}
                  </div>

                  {/* Progress Bar */}
                  <div>
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className={unlocked ? 'text-emerald-300 font-semibold' : 'text-slate-400'}>
                        {unlocked ? 'Tamamlandı' : 'İlerleme'}
                      </span>
                      <span className="font-mono-num text-slate-200">
                        {clamped}/{def.target} {def.unitLabel}
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-800 rounded-sm overflow-hidden">
                      <div
                        style={{ width: `${pct}%` }}
                        className={`h-full transition-[width] duration-200 ${
                          unlocked ? 'bg-emerald-400' : 'bg-sky-400'
                        }`}
                      />
                    </div>
                  </div>
                </div>

                {/* Reward Row */}
                <div className="pt-2.5 border-t border-slate-800/90 flex items-center justify-between gap-3">
                  <div className="text-xs min-w-0">
                    <span className="text-slate-400">Ödül: </span>
                    <span className={unlocked ? 'text-amber-300 font-semibold' : 'text-slate-200 font-medium'}>
                      {def.rewardTitle}
                    </span>
                  </div>
                  {unlocked && def.rewardKind === 'cosmetic' && (
                    <button
                      type="button"
                      onClick={() => handleEquip(def)}
                      disabled={equipped}
                      className={`px-3 py-1 rounded-md text-xs font-semibold shrink-0 transition-colors ${
                        equipped
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35 cursor-default'
                          : 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer'
                      }`}
                    >
                      {equipped ? 'Kuşanıldı' : 'Kuşan'}
                    </button>
                  )}
                  {unlocked && def.rewardKind === 'perk' && (
                    <span className="text-[11px] font-semibold text-emerald-300 shrink-0">
                      Etkin
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-slate-700/70 flex flex-wrap items-center justify-between gap-3 bg-[#0d1523]">
          <span className="text-xs text-slate-400 font-mono-num">
            Kalkan Emilimi: {Math.floor(store.stats.totalShieldAbsorbed)} · Saha Noktası: {store.stats.totalStationsCollected} · Kusursuz Bölüm: {store.stats.flawlessClears}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 font-display font-bold text-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            Kapat
          </button>
        </div>
      </div>
    </div>
  );
};
