import React, { useState } from 'react';
import {
  Award,
  Backpack,
  Cloud,
  CloudCheck,
  Coins,
  LogIn,
  LogOut,
  Shield,
  Sparkles,
  TrendingUp,
  User as UserIcon,
  X,
} from 'lucide-react';
import { WEAPON_DEFS } from '../game/inventory';
import {
  type PlayerProfileData,
  UPGRADE_CATALOG,
  type UpgradeKey,
  getUpgradeCreditCost,
  getXpForNextLevel,
} from '../game/progression';

interface ProgressionModalProps {
  profile: PlayerProfileData | null;
  authLoading: boolean;
  cloudSaving: boolean;
  lastSavedText: string | null;
  authError: string | null;
  onSignInGoogle: () => void;
  onSignOutGoogle: () => void;
  onUpgradeStat: (key: UpgradeKey, payment: 'skill' | 'credits') => void;
  onManualCloudSave: () => void;
  onClose: () => void;
}

export const ProgressionModal: React.FC<ProgressionModalProps> = ({
  profile,
  authLoading,
  cloudSaving,
  lastSavedText,
  authError,
  onSignInGoogle,
  onSignOutGoogle,
  onUpgradeStat,
  onManualCloudSave,
  onClose,
}) => {
  const [upgradingKey, setUpgradingKey] = useState<UpgradeKey | null>(null);

  const handleUpgrade = (key: UpgradeKey, payment: 'skill' | 'credits') => {
    setUpgradingKey(key);
    onUpgradeStat(key, payment);
    window.setTimeout(() => setUpgradingKey(null), 180);
  };

  const neededXp = profile ? getXpForNextLevel(profile.level) : 140;
  const xpPct = profile ? Math.min(100, Math.round((profile.xp / Math.max(1, neededXp)) * 100)) : 0;

  return (
    <div
      className="fixed inset-0 z-40 bg-[#080f1b]/92 flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-label="Karakter Gelişimi ve Bulut Kayıt"
    >
      <div className="max-w-4xl w-full max-h-[90vh] bg-[#0f1829] border border-slate-400/25 rounded-xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 sm:px-6 py-4 border-b border-slate-700/75 bg-[#0b1320]">
          <div className="flex items-center gap-3">
            <TrendingUp className="w-5 h-5 text-emerald-400 shrink-0" />
            <div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-white">
                Operatif Gelişimi &amp; Google Bulut Kaydı
              </h2>
              <p className="text-xs text-slate-400">
                Google hesabınla seviye, kredi, kalıcı yetenekler ve envanterin otomatik korunur
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Gelişim panelini kapat"
            className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {authError && (
            <div className="rounded-lg border border-rose-400/45 bg-rose-500/12 px-4 py-2.5 text-xs text-rose-200">
              {authError}
            </div>
          )}

          {/* Signed-out state */}
          {!profile ? (
            <div className="rounded-xl border border-sky-400/35 bg-[#121e33] p-6 sm:p-8 text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-lg bg-sky-500/15 border border-sky-400/35 flex items-center justify-center">
                <Cloud className="w-7 h-7 text-sky-300" />
              </div>
              <div className="space-y-1.5 max-w-md mx-auto">
                <h3 className="font-display text-xl font-bold text-white">
                  Google Hesabınla Bağlan
                </h3>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Giriş yaptığında kazandığın tüm TP, Kredi, kalıcı karakter yükseltmeleri, silah-zırh envanterin ve 4 kişilik çok oyunculu odalara erişimin kalıcı olarak kaydedilir.
                </p>
              </div>
              <button
                type="button"
                disabled={authLoading}
                onClick={onSignInGoogle}
                className="px-6 py-3 rounded-lg bg-sky-400 hover:bg-sky-300 disabled:opacity-60 text-slate-950 font-display font-bold text-sm inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                {authLoading ? 'Bağlanıyor...' : 'Google ile Giriş Yap'}
              </button>
            </div>
          ) : (
            <>
              {/* Operative Account Card */}
              <div className="rounded-xl border border-slate-700/80 bg-[#121d30] p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    {profile.photoURL ? (
                      <img
                        src={profile.photoURL}
                        alt={profile.displayName}
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-lg border border-sky-400/40 object-cover"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-lg bg-sky-500/15 border border-sky-400/35 flex items-center justify-center">
                        <UserIcon className="w-6 h-6 text-sky-300" />
                      </div>
                    )}
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-display text-lg font-bold text-white">
                          {profile.displayName}
                        </span>
                        <span className="font-mono-num text-xs font-bold text-sky-300 bg-sky-500/15 border border-sky-400/35 px-2 py-0.5 rounded">
                          SV.{profile.level}
                        </span>
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5 font-mono-num">
                        Vurulan: {profile.stats.totalKills} · Boss: {profile.stats.bossesDefeated} · Görev: {profile.stats.missionsCompleted}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={cloudSaving}
                      onClick={onManualCloudSave}
                      className="px-3.5 py-2 rounded-lg bg-emerald-500/18 hover:bg-emerald-500/28 border border-emerald-400/45 text-emerald-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <CloudCheck className="w-4 h-4 text-emerald-300" />
                      {cloudSaving ? 'Kaydediliyor...' : 'Buluta Kaydet'}
                    </button>
                    <button
                      type="button"
                      onClick={onSignOutGoogle}
                      className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-rose-500/20 border border-slate-700 hover:border-rose-400/40 text-slate-300 hover:text-rose-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Çıkış
                    </button>
                  </div>
                </div>

                {/* XP Bar & Currencies */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-3 border-t border-slate-700/60 items-center">
                  <div className="md:col-span-6 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-300 font-medium">Seviye İlerlemesi</span>
                      <span className="font-mono-num text-sky-300 font-semibold">
                        {profile.xp} / {neededXp} TP
                      </span>
                    </div>
                    <div className="w-full h-2.5 bg-slate-800 rounded-xs overflow-hidden">
                      <div
                        style={{ width: `${xpPct}%` }}
                        className="h-full bg-sky-400 transition-[width] duration-200"
                      />
                    </div>
                  </div>

                  <div className="md:col-span-3 bg-[#0c1424] border border-slate-700/80 rounded-lg px-3.5 py-2 flex items-center justify-between">
                    <span className="text-xs text-slate-400 flex items-center gap-1.5">
                      <Coins className="w-4 h-4 text-amber-300" />
                      Kredi
                    </span>
                    <span className="font-mono-num text-base font-bold text-amber-300">
                      {profile.credits}
                    </span>
                  </div>

                  <div className="md:col-span-3 bg-[#0c1424] border border-slate-700/80 rounded-lg px-3.5 py-2 flex items-center justify-between">
                    <span className="text-xs text-slate-400 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-emerald-300" />
                      Yetenek Puanı
                    </span>
                    <span className="font-mono-num text-base font-bold text-emerald-300">
                      {profile.skillPoints}
                    </span>
                  </div>
                </div>

                {lastSavedText && (
                  <div className="text-[11px] text-emerald-300 font-medium">
                    Bulut Durumu: {lastSavedText}
                  </div>
                )}
              </div>

              {/* Permanent Character Upgrades */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm font-bold text-slate-100 uppercase tracking-wide flex items-center gap-2">
                    <Award className="w-4 h-4 text-sky-400" />
                    Kalıcı Karakter Geliştirmeleri (Maks. Sv.10)
                  </h3>
                  <span className="text-xs text-slate-400">
                    Tüm tekli ve 4 kişilik haritalarda aktif
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {UPGRADE_CATALOG.map((u) => {
                    const curLvl = profile.upgrades[u.key];
                    const maxed = curLvl >= u.maxLevel;
                    const creditCost = getUpgradeCreditCost(curLvl);
                    const canSkill = !maxed && profile.skillPoints > 0;
                    const canCredits = !maxed && profile.credits >= creditCost;

                    return (
                      <div
                        key={u.key}
                        className={`rounded-lg border p-3.5 bg-[#101a2c] space-y-2.5 transition-colors ${
                          upgradingKey === u.key ? 'border-emerald-400' : 'border-slate-700/80'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-display text-sm font-bold text-white">
                              {u.title}
                            </div>
                            <div className="text-xs text-slate-400 mt-0.5">{u.effectPerLevel}</div>
                          </div>
                          <span className="font-mono-num text-xs font-bold text-sky-300 shrink-0">
                            Sv.{curLvl}/{u.maxLevel}
                          </span>
                        </div>

                        {/* 10-step progress bar */}
                        <div className="grid grid-cols-10 gap-1">
                          {Array.from({ length: 10 }).map((_, idx) => (
                            <div
                              key={idx}
                              className={`h-1.5 rounded-xs ${
                                idx < curLvl ? 'bg-emerald-400' : 'bg-slate-800'
                              }`}
                            />
                          ))}
                        </div>

                        {maxed ? (
                          <div className="text-xs font-semibold text-emerald-300">
                            Maksimum seviyeye ulaşıldı
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 pt-0.5">
                            <button
                              type="button"
                              disabled={!canSkill}
                              onClick={() => handleUpgrade(u.key, 'skill')}
                              className={`flex-1 py-1.5 px-2.5 rounded-md text-xs font-bold transition-colors ${
                                canSkill
                                  ? 'bg-emerald-400 hover:bg-emerald-300 text-slate-950 cursor-pointer'
                                  : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                              }`}
                            >
                              1 Yetenek Puanı
                            </button>
                            <button
                              type="button"
                              disabled={!canCredits}
                              onClick={() => handleUpgrade(u.key, 'credits')}
                              className={`flex-1 py-1.5 px-2.5 rounded-md text-xs font-bold font-mono-num transition-colors ${
                                canCredits
                                  ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer'
                                  : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                              }`}
                            >
                              {creditCost} Kredi
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Persisted Cloud Inventory Summary */}
              <div className="rounded-xl border border-slate-700/80 bg-[#0c1424] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Backpack className="w-4 h-4 text-amber-300" />
                    <h3 className="font-display text-sm font-bold text-slate-100 uppercase tracking-wide">
                      Bulutta Kayıtlı Envanterin
                    </h3>
                  </div>
                  <span className="font-mono-num text-xs text-slate-400">
                    Çantada {profile.savedInventory.bagItems.length} kalem kayıtlı
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                  <div className="rounded-lg bg-[#111c30] border border-slate-700/70 p-2.5">
                    <div className="text-[11px] text-slate-400">1. Silah</div>
                    <div className="font-semibold text-white mt-0.5 truncate">
                      {profile.savedInventory.weapons[0]
                        ? WEAPON_DEFS[profile.savedInventory.weapons[0].weaponId].name
                        : 'Boş'}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#111c30] border border-slate-700/70 p-2.5">
                    <div className="text-[11px] text-slate-400">2. Silah</div>
                    <div className="font-semibold text-white mt-0.5 truncate">
                      {profile.savedInventory.weapons[1]
                        ? WEAPON_DEFS[profile.savedInventory.weapons[1].weaponId].name
                        : 'Boş'}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#111c30] border border-slate-700/70 p-2.5">
                    <div className="text-[11px] text-slate-400 flex items-center gap-1">
                      <Shield className="w-3 h-3 text-sky-300" />
                      Kask &amp; Zırh
                    </div>
                    <div className="font-semibold text-white mt-0.5 truncate">
                      {profile.savedInventory.helmet
                        ? `Kask Sv.${profile.savedInventory.helmet.tier}`
                        : 'Kask Yok'}{' '}
                      ·{' '}
                      {profile.savedInventory.vest
                        ? `Zırh Sv.${profile.savedInventory.vest.tier}`
                        : 'Zırh Yok'}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#111c30] border border-slate-700/70 p-2.5">
                    <div className="text-[11px] text-slate-400">Çanta &amp; Kalkan</div>
                    <div className="font-semibold text-white mt-0.5 truncate">
                      Çanta Sv.{profile.savedInventory.backpack.tier} · Çekirdek Sv.
                      {profile.savedInventory.shieldCore.tier}
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
