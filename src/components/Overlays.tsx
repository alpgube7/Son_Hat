import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Coins,
  Home,
  LogIn,
  LogOut,
  Map as MapIcon,
  Play,
  RotateCw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
  Trophy,
  User as UserIcon,
  Users,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import {
  ACHIEVEMENTS,
  type AchievementStore,
  type SavedSessionSnapshot,
} from '../game/achievements';
import type { WeaponLoadout } from '../game/customization';
import type {
  CoopRoomData,
  PlayerProfileData,
  UpgradeKey,
} from '../game/progression';
import type { HudSnapshot, LevelConfig, QualityLevel } from '../game/types';
import { AchievementsModal } from './AchievementsModal';
import { ArmoryModal } from './ArmoryModal';
import { MultiplayerLobbyModal } from './MultiplayerLobbyModal';
import { ProgressionModal } from './ProgressionModal';

interface OverlaysProps {
  hud: HudSnapshot;
  levels: LevelConfig[];
  completedLevels: string[];
  achievementStore: AchievementStore;
  savedSession: SavedSessionSnapshot | null;
  exitPromptMode: boolean;
  webglError: string | null;
  user: User | null;
  profile: PlayerProfileData | null;
  authLoading: boolean;
  cloudSaving: boolean;
  lastSavedText: string | null;
  authError: string | null;
  activeRoom: CoopRoomData | null;
  onActiveRoomChange: (room: CoopRoomData | null) => void;
  onSignInGoogle: () => void;
  onSignOutGoogle: () => void;
  onUpgradeStat: (key: UpgradeKey, payment: 'skill' | 'credits') => void;
  onManualCloudSave: () => void;
  onConnectRoomSocket: (room: CoopRoomData) => void;
  onLaunchCoopMatch: (room: CoopRoomData) => void;
  onDisconnectRoomSocket: () => void;
  onStart: () => void;
  onResume: () => void;
  onRestart: () => void;
  onResumeSavedSession: () => void;
  onDiscardSavedSession: () => void;
  onExitToMainMenu: (saveProgress: boolean) => void;
  onSelectLevel: (levelId: string, autoStart?: boolean) => void;
  onNextLevel: () => void;
  onQualityChange: (q: QualityLevel) => void;
  onToggleMute: () => void;
  onLoadoutChange: (partial: Partial<WeaponLoadout>) => void;
}

export const Overlays: React.FC<OverlaysProps> = ({
  hud,
  levels,
  completedLevels,
  achievementStore,
  savedSession,
  exitPromptMode,
  webglError,
  user,
  profile,
  authLoading,
  cloudSaving,
  lastSavedText,
  authError,
  activeRoom,
  onActiveRoomChange,
  onSignInGoogle,
  onSignOutGoogle,
  onUpgradeStat,
  onManualCloudSave,
  onConnectRoomSocket,
  onLaunchCoopMatch,
  onDisconnectRoomSocket,
  onStart,
  onResume,
  onRestart,
  onResumeSavedSession,
  onDiscardSavedSession,
  onExitToMainMenu,
  onSelectLevel,
  onNextLevel,
  onQualityChange,
  onToggleMute,
  onLoadoutChange,
}) => {
  const [showLevelSelect, setShowLevelSelect] = useState(false);
  const [showArmory, setShowArmory] = useState(false);
  const [showAchievements, setShowAchievements] = useState(false);
  const [showProgression, setShowProgression] = useState(false);
  const [showMultiplayer, setShowMultiplayer] = useState(false);

  if (webglError) {
    return (
      <div className="fixed inset-0 z-40 bg-[#0d1420] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#131d2e] border border-rose-400/30 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-3 text-rose-300">
            <AlertTriangle className="w-6 h-6 shrink-0" />
            <h1 className="font-display text-xl font-bold text-slate-50">
              WebGL Başlatılamadı
            </h1>
          </div>
          <p className="text-sm text-slate-300 leading-relaxed">{webglError}</p>
          <p className="text-xs text-slate-400 leading-relaxed">
            Son Hat: Sektör 07 gerçek zamanlı 3D sahne gerektirir. Tarayıcı ayarlarından donanım hızlandırmayı etkinleştirip sayfayı yenileyin.
          </p>
        </div>
      </div>
    );
  }

  const currentLevel = levels.find((l) => l.id === hud.levelId) || levels[0];
  const nextLevel = levels.find((l) => l.index === hud.levelIndex + 1) || null;
  const prevLevel = levels.find((l) => l.index === hud.levelIndex - 1) || levels[levels.length - 1];
  const cycleNextLevel = nextLevel || levels[0];

  if (showMultiplayer) {
    return (
      <MultiplayerLobbyModal
        user={user}
        profile={profile}
        activeRoom={activeRoom}
        onActiveRoomChange={onActiveRoomChange}
        onConnectRoomSocket={onConnectRoomSocket}
        onLaunchMatch={(room) => {
          setShowMultiplayer(false);
          onLaunchCoopMatch(room);
        }}
        onDisconnectRoomSocket={onDisconnectRoomSocket}
        onSignInGoogle={onSignInGoogle}
        onClose={() => setShowMultiplayer(false)}
      />
    );
  }

  if (showProgression) {
    return (
      <ProgressionModal
        profile={profile}
        authLoading={authLoading}
        cloudSaving={cloudSaving}
        lastSavedText={lastSavedText}
        authError={authError}
        onSignInGoogle={onSignInGoogle}
        onSignOutGoogle={onSignOutGoogle}
        onUpgradeStat={onUpgradeStat}
        onManualCloudSave={onManualCloudSave}
        onClose={() => setShowProgression(false)}
      />
    );
  }

  if (showAchievements) {
    return (
      <AchievementsModal
        store={achievementStore}
        loadout={hud.loadout}
        onEquipReward={onLoadoutChange}
        onClose={() => setShowAchievements(false)}
      />
    );
  }

  if (showArmory) {
    return (
      <ArmoryModal
        loadout={hud.loadout}
        unlockedAchievementIds={achievementStore.unlockedIds}
        onChange={onLoadoutChange}
        onClose={() => setShowArmory(false)}
      />
    );
  }

  if (showLevelSelect) {
    return (
      <div className="fixed inset-0 z-40 bg-[#0a101b]/92 flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-5xl w-full max-h-[90vh] bg-[#101929] border border-slate-400/25 rounded-xl flex flex-col overflow-hidden">
          <div className="flex items-center justify-between gap-4 px-5 sm:px-6 py-4 border-b border-slate-700/70">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
                Bölüm Seçimi ({levels.length} Farklı Dünya)
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Her bölüm kendi mimarisi, atmosferi, koruyucusu ve saha koşuluna sahiptir · Tamamlanan: {completedLevels.length}/{levels.length}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowLevelSelect(false)}
              aria-label="Bölüm seçimini kapat"
              className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="overflow-y-auto p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {levels.map((lvl) => {
              const isSelected = lvl.id === hud.levelId;
              const isDone = completedLevels.includes(lvl.id);
              return (
                <div
                  key={lvl.id}
                  className={`rounded-lg border transition-colors flex flex-col justify-between p-4 bg-[#0d1523] ${
                    isSelected
                      ? 'border-sky-400 bg-[#132036]'
                      : 'border-slate-700/80 hover:border-slate-500'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-5 rounded-xs shrink-0"
                          style={{ backgroundColor: lvl.themeColor }}
                        />
                        <span className="font-mono-num text-xs font-bold text-slate-300">
                          BÖLÜM {String(lvl.index).padStart(2, '0')}
                        </span>
                      </div>
                      {isDone && (
                        <span className="flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Tamamlandı
                        </span>
                      )}
                    </div>

                    <div>
                      <div className="font-display text-base font-bold text-white leading-snug">
                        {lvl.name}
                      </div>
                      <div className="text-xs text-slate-400">{lvl.subtitle}</div>
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed line-clamp-2">
                      {lvl.description}
                    </p>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-slate-800 space-y-2.5">
                    <div className="flex items-center justify-between text-[11px] text-slate-400 gap-2">
                      <span className="truncate text-sky-300 font-medium">{lvl.modifierLabel}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectLevel(lvl.id, true);
                          setShowLevelSelect(false);
                        }}
                        className="flex-1 py-1.5 px-3 rounded-md bg-sky-400 hover:bg-sky-300 text-slate-950 font-display font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        Başlat
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectLevel(lvl.id, false);
                          setShowLevelSelect(false);
                        }}
                        className="py-1.5 px-2.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition-colors cursor-pointer"
                      >
                        Önizle
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // Title Overlay over live 3D selected biome
  if (hud.phase === 'READY') {
    return (
      <div className="fixed inset-0 z-30 flex flex-col justify-between p-4 sm:p-8 bg-gradient-to-t from-[#0b121e]/88 via-[#0b121e]/20 to-[#0b121e]/50">
        {/* Top Bar: Active Level + Google Profile Bar + Quality/Sound */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-100 font-medium bg-[#0e1624]/86 border border-slate-400/20 rounded-lg px-3.5 py-2">
            <span
              className="w-2.5 h-2.5 rounded-xs shrink-0"
              style={{ backgroundColor: currentLevel.themeColor }}
            />
            <span className="font-mono-num text-sky-300 font-semibold">
              Bölüm {String(hud.levelIndex).padStart(2, '0')}/{hud.totalLevels}
            </span>
            <span aria-hidden="true" className="text-slate-500">·</span>
            <span>{hud.levelName}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Google Account Cloud Profile Bar */}
            {profile ? (
              <button
                type="button"
                onClick={() => setShowProgression(true)}
                className="flex items-center gap-2.5 bg-[#0e1624]/92 hover:bg-[#162339] border border-emerald-400/40 rounded-lg px-3 py-1.5 text-xs transition-colors cursor-pointer"
              >
                {profile.photoURL ? (
                  <img
                    src={profile.photoURL}
                    alt={profile.displayName}
                    referrerPolicy="no-referrer"
                    className="w-6 h-6 rounded object-cover"
                  />
                ) : (
                  <UserIcon className="w-4 h-4 text-emerald-300" />
                )}
                <span className="font-semibold text-white max-w-[120px] truncate">
                  {profile.displayName}
                </span>
                <span className="font-mono-num text-sky-300 font-bold">Sv.{profile.level}</span>
                <span className="font-mono-num text-amber-300 flex items-center gap-0.5">
                  <Coins className="w-3.5 h-3.5" />
                  {profile.credits}
                </span>
              </button>
            ) : (
              <button
                type="button"
                disabled={authLoading}
                onClick={onSignInGoogle}
                className="flex items-center gap-2 bg-[#0e1624]/92 hover:bg-[#172640] border border-sky-400/50 text-sky-200 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer"
              >
                <LogIn className="w-4 h-4 text-sky-300" />
                {authLoading ? 'Bağlanıyor...' : 'Google ile Giriş Yap'}
              </button>
            )}

            <div className="flex items-center bg-[#0e1624]/88 border border-slate-400/25 rounded-lg p-1 text-xs">
              <button
                type="button"
                onClick={() => onQualityChange('high')}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  hud.quality === 'high'
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Yüksek
              </button>
              <button
                type="button"
                onClick={() => onQualityChange('low')}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  hud.quality === 'low'
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Düşük
              </button>
            </div>
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={hud.muted ? 'Sesi aç' : 'Sesi kapat'}
              className="w-9 h-9 rounded-lg bg-[#0e1624]/88 border border-slate-400/25 text-slate-200 hover:text-white flex items-center justify-center cursor-pointer"
            >
              {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Bottom-left anchored launch card */}
        <div className="max-w-xl bg-[#0e1624]/92 border border-slate-300/20 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-sky-300">
                {currentLevel.subtitle} · Boss: {currentLevel.bossTheme.name}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onSelectLevel(prevLevel.id, false)}
                  aria-label="Önceki bölüm"
                  className="w-7 h-7 rounded-md bg-slate-800/90 hover:bg-slate-700 text-slate-200 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onSelectLevel(cycleNextLevel.id, false)}
                  aria-label="Sonraki bölüm"
                  className="w-7 h-7 rounded-md bg-slate-800/90 hover:bg-slate-700 text-slate-200 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight text-balance">
              Son Hat: {currentLevel.name}
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              {currentLevel.description}
            </p>
            <div className="text-xs font-medium text-amber-300 pt-0.5">
              Saha Koşulu: {currentLevel.modifierLabel}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-1 text-[11px] text-slate-300 pt-2 border-t border-slate-700/60">
            <div><strong className="text-slate-100">WASD</strong> · Hareket</div>
            <div><strong className="text-slate-100">Sol Tık / R</strong> · Ateş &amp; Şarjör</div>
            <div><strong className="text-slate-100">Q / Sağ Tık</strong> · Kalkan</div>
            <div><strong className="text-slate-100">Tab / F</strong> · Çanta &amp; Ganimet</div>
            <div><strong className="text-slate-100">1-2 / 4-8</strong> · Silah &amp; Enerji</div>
            <div><strong className="text-slate-100">Shift / E</strong> · Sıyrıl &amp; Röle</div>
          </div>

          {savedSession && (
            <div className="bg-[#0b1525] border border-emerald-400/40 rounded-lg p-3 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-emerald-300 font-semibold truncate">
                  Kayıtlı Görev · Bölüm {savedSession.levelIndex} ({savedSession.levelName})
                </span>
                <span className="font-mono-num text-slate-300 shrink-0">
                  {savedSession.phase === 'BOSS'
                    ? 'Boss Savaşı'
                    : `Kısım ${savedSession.currentStage}/10`}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onResumeSavedSession}
                  className="flex-1 py-2 px-4 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Kaldığın Yerden Devam Et
                </button>
                <button
                  type="button"
                  onClick={onDiscardSavedSession}
                  aria-label="Kayıtlı görevi sil"
                  title="Kayıtlı görevi sil"
                  className="w-10 h-9 rounded-lg bg-slate-800 hover:bg-rose-500/25 border border-slate-700 hover:border-rose-400/45 text-slate-300 hover:text-rose-200 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={onStart}
              className="col-span-2 px-5 py-3 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 font-display font-bold text-sm tracking-wide flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              {savedSession ? 'Tek Oyunculu Yeni Görev' : 'Tek Oyunculu Görevi Başlat'}
            </button>

            {/* 4-Player Co-op Lobby */}
            <button
              type="button"
              onClick={() => setShowMultiplayer(true)}
              className="col-span-2 px-4 py-2.5 rounded-lg bg-indigo-500/25 hover:bg-indigo-500/35 text-indigo-100 border border-indigo-400/55 font-display font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Users className="w-4 h-4 text-sky-300 shrink-0" />
              4 Kişilik Çok Oyunculu Operasyon (Büyük Labirent)
            </button>

            {/* Character Progression & Cloud Inventory */}
            <button
              type="button"
              onClick={() => setShowProgression(true)}
              className="px-3.5 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-200 border border-emerald-400/40 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <TrendingUp className="w-4 h-4 text-emerald-300 shrink-0" />
              Gelişim &amp; Bulut Kayıt
            </button>

            <button
              type="button"
              onClick={() => setShowArmory(true)}
              className="px-3.5 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-200 border border-amber-400/35 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Wrench className="w-4 h-4 text-amber-300 shrink-0" />
              Silah &amp; Kalkan
            </button>

            <button
              type="button"
              onClick={() => setShowAchievements(true)}
              className="px-3.5 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-600/60 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Trophy className="w-4 h-4 text-amber-300 shrink-0" />
              Başarımlar ({achievementStore.unlockedIds.length}/{ACHIEVEMENTS.length})
            </button>

            <button
              type="button"
              onClick={() => setShowLevelSelect(true)}
              className="px-3.5 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-600/60 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <MapIcon className="w-4 h-4 text-sky-300 shrink-0" />
              Harita Seç ({levels.length})
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Pause / Main Menu Exit Modal
  if (hud.paused) {
    return (
      <div className="fixed inset-0 z-30 bg-[#0b121e]/78 flex items-center justify-center p-5">
        <div className="max-w-md w-full bg-[#111b2c] border border-slate-400/25 rounded-xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-bold text-white">
                {exitPromptMode ? 'Ana Menüye Çıkış' : 'Duraklatıldı'}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Bölüm {hud.levelIndex}/{hud.totalLevels} · {hud.levelName}
              </p>
            </div>
            <span className="text-xs text-sky-300 font-mono-num">
              {hud.bossActive ? 'Boss Savaşı' : `Kısım ${hud.waveNumber}/${hud.totalWaves}`}
            </span>
          </div>

          <div className="space-y-3 py-3 border-y border-slate-700/60">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-slate-200 flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-sky-400" />
                Görsel Kalite
              </span>
              <div className="flex items-center bg-[#0a101b] border border-slate-700 rounded-lg p-1 text-xs">
                <button
                  type="button"
                  onClick={() => onQualityChange('high')}
                  className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                    hud.quality === 'high'
                      ? 'bg-sky-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Yüksek
                </button>
                <button
                  type="button"
                  onClick={() => onQualityChange('low')}
                  className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                    hud.quality === 'low'
                      ? 'bg-sky-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Düşük
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-slate-200 flex items-center gap-2">
                {hud.muted ? (
                  <VolumeX className="w-4 h-4 text-slate-400" />
                ) : (
                  <Volume2 className="w-4 h-4 text-sky-400" />
                )}
                Ses Efektleri
              </span>
              <button
                type="button"
                onClick={onToggleMute}
                className="px-3 py-1.5 rounded-lg bg-[#0a101b] border border-slate-700 text-xs font-medium text-slate-200 hover:text-white cursor-pointer"
              >
                {hud.muted ? 'Kapalı' : 'Açık'}
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={onResume}
                className="flex-1 py-2.5 px-4 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 font-semibold text-sm transition-colors cursor-pointer"
              >
                Oyuna Devam Et
              </button>
              <button
                type="button"
                onClick={onRestart}
                className="flex-1 py-2.5 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-sm border border-slate-600/50 transition-colors cursor-pointer"
              >
                Yeniden Başlat
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setShowProgression(true)}
                className="py-2 px-2 rounded-lg bg-[#0b1322] hover:bg-slate-800 text-emerald-200 font-semibold text-xs border border-emerald-400/35 flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <TrendingUp className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                Gelişim &amp; Kayıt
              </button>
              <button
                type="button"
                onClick={() => setShowArmory(true)}
                className="py-2 px-2 rounded-lg bg-[#0b1322] hover:bg-slate-800 text-amber-200 font-semibold text-xs border border-amber-400/30 flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Wrench className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                Silah &amp; Kalkan
              </button>
              <button
                type="button"
                onClick={() => setShowAchievements(true)}
                className="py-2 px-2 rounded-lg bg-[#0b1322] hover:bg-slate-800 text-slate-200 font-semibold text-xs border border-slate-700 flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Trophy className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                Başarımlar
              </button>
              <button
                type="button"
                onClick={() => setShowLevelSelect(true)}
                className="py-2 px-2 rounded-lg bg-[#0b1322] hover:bg-slate-800 text-sky-300 font-semibold text-xs border border-slate-700 flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <MapIcon className="w-3.5 h-3.5 shrink-0" />
                Harita Seç
              </button>
            </div>

            <div
              className={`pt-3 mt-1 border-t space-y-2 ${
                exitPromptMode ? 'border-sky-400/45' : 'border-slate-700/60'
              }`}
            >
              <div className="text-[11px] font-medium text-slate-400">
                Ana Menüye Dönüş Seçeneği
              </div>
              <button
                type="button"
                onClick={() => onExitToMainMenu(true)}
                className="w-full py-2.5 px-4 rounded-lg bg-emerald-500/18 hover:bg-emerald-500/28 text-emerald-200 border border-emerald-400/45 font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Save className="w-4 h-4 text-emerald-300 shrink-0" />
                Kaydet ve Ana Menüye Çık
              </button>
              <button
                type="button"
                onClick={() => onExitToMainMenu(false)}
                className="w-full py-2 px-4 rounded-lg bg-[#0b1322] hover:bg-rose-500/20 text-rose-200 border border-rose-400/30 font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                Kaydetmeden Çık (Devamsız)
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Victory / Defeat Result Screen
  if (hud.phase === 'VICTORY' || hud.phase === 'DEFEAT') {
    const victory = hud.phase === 'VICTORY';
    const defeatSubtitle =
      hud.defeatReason === 'RELAY_DESTROYED'
        ? 'Enerji rölesinin yapısal bütünlüğü tükendi.'
        : 'Saha görevlisi devre dışı kaldı.';

    const mins = Math.floor(hud.elapsedSeconds / 60);
    const secs = hud.elapsedSeconds % 60;
    const formattedTime = `${mins}:${secs.toString().padStart(2, '0')}`;

    return (
      <div className="fixed inset-0 z-30 bg-[#0b121e]/82 flex items-center justify-center p-5">
        <div className="max-w-md w-full bg-[#111b2c] border border-slate-400/25 rounded-xl p-6 sm:p-7 space-y-5">
          <div className="space-y-1.5">
            <div className="text-xs font-mono-num text-sky-300 font-semibold">
              Bölüm {hud.levelIndex}/{hud.totalLevels} · {hud.levelName}
            </div>
            <div className="flex items-center gap-2.5">
              {victory ? (
                <ShieldCheck className="w-6 h-6 text-emerald-400 shrink-0" />
              ) : (
                <AlertTriangle className="w-6 h-6 text-rose-400 shrink-0" />
              )}
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                {victory
                  ? nextLevel
                    ? 'Tahliye Hattı Açıldı'
                    : 'Tüm Sektörler Kurtarıldı!'
                  : 'Görev Başarısız'}
              </h2>
            </div>
            <p className="text-sm text-slate-300">
              {victory
                ? nextLevel
                  ? `${hud.bossName} devre dışı bırakıldı ve ${hud.levelName} geçişi güvenli hale getirildi.`
                  : `${hud.bossName} yok edildi! ${levels.length} sektörün tamamında tahliye hatları başarıyla açıldı.`
                : defeatSubtitle}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 py-4 border-y border-slate-700/60 text-center">
            <div>
              <div className="text-xs text-slate-400">Tamamlanan Kısım</div>
              <div className="font-display font-mono-num text-xl font-bold text-white mt-0.5">
                {hud.completedWaves}/{hud.totalWaves}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Vurulan Makine</div>
              <div className="font-display font-mono-num text-xl font-bold text-white mt-0.5">
                {hud.enemiesDefeated}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Süre</div>
              <div className="font-display font-mono-num text-xl font-bold text-white mt-0.5">
                {formattedTime}
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            {victory && nextLevel && (
              <button
                type="button"
                onClick={onNextLevel}
                className="w-full py-3 px-5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-display font-bold text-sm tracking-wide flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <span>Sonraki Bölüm: {nextLevel.name}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={onRestart}
                className={`flex-1 py-2.5 px-4 rounded-lg font-display font-bold text-sm tracking-wide flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  victory && nextLevel
                    ? 'bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-600/50'
                    : 'bg-sky-400 hover:bg-sky-300 text-slate-950'
                }`}
              >
                <RotateCw className="w-4 h-4" />
                Yeniden Başlat
              </button>
              <button
                type="button"
                onClick={() => setShowLevelSelect(true)}
                className="flex-1 py-2.5 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-600/50 font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <MapIcon className="w-4 h-4" />
                Bölüm Seç
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setShowProgression(true)}
                className="py-2 px-3 rounded-lg bg-[#0b1322] hover:bg-slate-800 text-emerald-200 border border-emerald-400/35 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <TrendingUp className="w-3.5 h-3.5 text-emerald-300" />
                Gelişim &amp; Kayıt
              </button>
              <button
                type="button"
                onClick={() => onExitToMainMenu(false)}
                className="py-2 px-3 rounded-lg bg-[#0b1322] hover:bg-slate-800 text-slate-200 border border-slate-700 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Home className="w-3.5 h-3.5 text-sky-300" />
                Ana Menüye Dön
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
