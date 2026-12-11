import React from 'react';
import { Check, Lock, Shield, Sliders, X, Zap } from 'lucide-react';
import { type AchievementId, getAchievementById } from '../game/achievements';
import {
  BULLET_EFFECTS,
  SHIELD_STYLES,
  WEAPON_SKINS,
  type WeaponLoadout,
  getBulletEffect,
  getShieldStyle,
  getWeaponSkin,
} from '../game/customization';

interface ArmoryModalProps {
  loadout: WeaponLoadout;
  unlockedAchievementIds: AchievementId[];
  onChange: (partial: Partial<WeaponLoadout>) => void;
  onClose: () => void;
}

export const ArmoryModal: React.FC<ArmoryModalProps> = ({
  loadout,
  unlockedAchievementIds,
  onChange,
  onClose,
}) => {
  const unlockedSet = new Set(unlockedAchievementIds);
  const activeSkin = getWeaponSkin(loadout.skinId);
  const activeEffect = getBulletEffect(loadout.effectId);
  const activeShield = getShieldStyle(loadout.shieldStyleId);

  const frameCss = `#${activeSkin.frameHex.toString(16).padStart(6, '0')}`;
  const shroudCss = `#${activeSkin.shroudHex.toString(16).padStart(6, '0')}`;
  const accentCss = `#${activeSkin.accentHex.toString(16).padStart(6, '0')}`;
  const coilCss = `#${activeSkin.coilEmissiveHex.toString(16).padStart(6, '0')}`;

  return (
    <div className="fixed inset-0 z-40 bg-[#0a101b]/92 flex items-center justify-center p-4 sm:p-6">
      <div className="max-w-4xl w-full max-h-[90vh] bg-[#101929] border border-slate-400/25 rounded-xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 sm:px-6 py-4 border-b border-slate-700/70">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
              Silah ve Kalkan Özelleştirme
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {activeSkin.name} · {activeEffect.name} · {activeShield.name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Özelleştirme menüsünü kapat"
            className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 sm:p-6 space-y-6">
          {/* Live Vector Preview Banner: Laser Rifle + Beam Effect + Energy Shield */}
          <div className="bg-[#0b1322] border border-slate-700/80 rounded-lg p-4 sm:p-5 flex flex-col md:flex-row items-center gap-5">
            <div className="w-full md:flex-1 flex items-center justify-center overflow-hidden">
              <svg
                viewBox="0 0 540 130"
                className="w-full max-w-[500px] h-28 sm:h-32"
                role="img"
                aria-label="Özelleştirilmiş lazer tüfeği ve mermi önizlemesi"
              >
                <defs>
                  <linearGradient id="beamGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor={activeEffect.cssColor} stopOpacity="1" />
                    <stop offset="60%" stopColor={activeEffect.cssGlow} stopOpacity="0.85" />
                    <stop offset="100%" stopColor={activeEffect.cssGlow} stopOpacity="0" />
                  </linearGradient>
                  <radialGradient id="shieldGlow" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor={activeShield.cssColor} stopOpacity="0.16" />
                    <stop offset="78%" stopColor={activeShield.cssColor} stopOpacity="0.34" />
                    <stop offset="100%" stopColor={activeShield.cssColor} stopOpacity="0" />
                  </radialGradient>
                </defs>

                {/* Subtle Energy Shield Emblem on Left */}
                <g transform="translate(52, 65)">
                  <circle cx="0" cy="0" r="42" fill="url(#shieldGlow)" />
                  <polygon
                    points="0,-34 29,-17 29,17 0,34 -29,17 -29,-17"
                    fill="none"
                    stroke={activeShield.cssColor}
                    strokeWidth="2"
                    strokeOpacity="0.85"
                  />
                  <polygon
                    points="0,-22 19,-11 19,11 0,22 -19,11 -19,-11"
                    fill="none"
                    stroke={activeShield.cssColor}
                    strokeWidth="1.2"
                    strokeOpacity="0.45"
                  />
                  <circle cx="0" cy="0" r="5" fill={activeShield.cssColor} />
                </g>

                {/* Stylized Side-Profile Sci-Fi Laser Rifle */}
                <g transform="translate(120, 26)">
                  {/* Stock & Main Chassis */}
                  <path
                    d="M 8 34 L 46 28 L 194 28 L 210 38 L 210 56 L 178 62 L 106 62 L 94 86 L 68 86 L 76 62 L 26 64 L 8 56 Z"
                    fill={frameCss}
                    stroke="#64748b"
                    strokeOpacity="0.35"
                    strokeWidth="1.5"
                  />
                  {/* Upper Armored Shroud */}
                  <path
                    d="M 48 16 L 176 16 L 190 29 L 174 36 L 54 36 L 42 26 Z"
                    fill={shroudCss}
                  />
                  {/* Glowing Energy Coil Strip */}
                  <rect x="86" y="37" width="96" height="9" rx="2" fill={coilCss} />
                  {/* Lower Power Cell */}
                  <rect x="112" y="59" width="42" height="16" rx="3" fill={accentCss} />
                  {/* Muzzle Barrel */}
                  <rect x="208" y="34" width="32" height="16" rx="2" fill={frameCss} />
                  <rect x="234" y="32" width="6" height="20" rx="1.5" fill={coilCss} />
                </g>

                {/* Muzzle Ring Flash + Laser Beam */}
                <g transform="translate(362, 68)">
                  <ellipse
                    cx="4"
                    cy="0"
                    rx="7"
                    ry="20"
                    fill="none"
                    stroke={activeEffect.cssGlow}
                    strokeWidth="2.5"
                    opacity="0.85"
                  />
                  {/* Outer beam glow */}
                  <rect
                    x="6"
                    y={-(activeEffect.boltRadius * 110)}
                    width={activeEffect.boltLength * 62}
                    height={activeEffect.boltRadius * 220}
                    rx="8"
                    fill="url(#beamGrad)"
                    opacity="0.55"
                  />
                  {/* Bright inner core beam */}
                  <rect
                    x="6"
                    y={-(activeEffect.boltRadius * 48)}
                    width={activeEffect.boltLength * 58}
                    height={activeEffect.boltRadius * 96}
                    rx="4"
                    fill={activeEffect.cssColor}
                  />
                  {/* Optional Halo Energy Ring for Arc / Quantum */}
                  {activeEffect.hasHaloRing && (
                    <>
                      <ellipse
                        cx="58"
                        cy="0"
                        rx="5"
                        ry="16"
                        fill="none"
                        stroke={activeEffect.cssColor}
                        strokeWidth="2"
                        opacity="0.9"
                      />
                      <ellipse
                        cx="104"
                        cy="0"
                        rx="4"
                        ry="12"
                        fill="none"
                        stroke={activeEffect.cssGlow}
                        strokeWidth="1.8"
                        opacity="0.7"
                      />
                    </>
                  )}
                </g>
              </svg>
            </div>

            <div className="w-full md:w-56 border-t md:border-t-0 md:border-l border-slate-800 pt-3 md:pt-0 md:pl-5 space-y-1.5 text-xs">
              <div className="font-display font-bold text-sm text-white">Aktif Donanım</div>
              <div className="text-slate-300">
                <span className="text-slate-400">Kaplama:</span> {activeSkin.name}
              </div>
              <div className="text-slate-300">
                <span className="text-slate-400">Mermi:</span> {activeEffect.name}
              </div>
              <div className="text-slate-300">
                <span className="text-slate-400">Kalkan:</span> {activeShield.name}
              </div>
              <div className="text-[11px] text-sky-300 pt-1">
                Değişiklikler 3D karaktere anında uygulanır.
              </div>
            </div>
          </div>

          {/* 1. Laser Rifle Color Coatings */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
                <Sliders className="w-4 h-4 text-sky-400" />
                Lazer Tüfeği Kaplaması
              </h3>
              <span className="text-xs text-slate-400">{WEAPON_SKINS.length} Renk Seçeneği</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {WEAPON_SKINS.map((skin) => {
                const selected = skin.id === loadout.skinId;
                const reqId = skin.unlockAchievementId;
                const locked = Boolean(reqId && !unlockedSet.has(reqId));
                const reqDef = reqId ? getAchievementById(reqId) : undefined;
                return (
                  <button
                    key={skin.id}
                    type="button"
                    disabled={locked}
                    onClick={() => !locked && onChange({ skinId: skin.id })}
                    className={`text-left p-3.5 rounded-lg border transition-colors ${
                      locked
                        ? 'bg-[#0a101b] border-slate-800 opacity-65 cursor-not-allowed'
                        : selected
                          ? 'bg-[#15243b] border-sky-400 cursor-pointer'
                          : 'bg-[#0d1523] border-slate-700/80 hover:border-slate-500 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-1.5">
                        {skin.swatches.map((hex, idx) => (
                          <span
                            key={idx}
                            className="w-5 h-3 rounded-xs border border-white/15"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                      {locked ? (
                        <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      ) : selected ? (
                        <Check className="w-4 h-4 text-sky-300 shrink-0" />
                      ) : null}
                    </div>
                    <div className="font-display text-sm font-bold text-white leading-tight">
                      {skin.name}
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {locked && reqDef
                        ? `Başarım Gerekli: ${reqDef.title}`
                        : reqDef
                          ? `${skin.finishLabel} · Başarım Ödülü`
                          : skin.finishLabel}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. Laser Bullet & Impact Effects */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
                <Zap className="w-4 h-4 text-amber-300" />
                Mermi Efekti ve Işın Rengi
              </h3>
              <span className="text-xs text-slate-400">{BULLET_EFFECTS.length} Efekt</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {BULLET_EFFECTS.map((effect) => {
                const selected = effect.id === loadout.effectId;
                const reqId = effect.unlockAchievementId;
                const locked = Boolean(reqId && !unlockedSet.has(reqId));
                const reqDef = reqId ? getAchievementById(reqId) : undefined;
                return (
                  <button
                    key={effect.id}
                    type="button"
                    disabled={locked}
                    onClick={() => !locked && onChange({ effectId: effect.id })}
                    className={`text-left p-3.5 rounded-lg border transition-colors ${
                      locked
                        ? 'bg-[#0a101b] border-slate-800 opacity-65 cursor-not-allowed'
                        : selected
                          ? 'bg-[#15243b] border-sky-400 cursor-pointer'
                          : 'bg-[#0d1523] border-slate-700/80 hover:border-slate-500 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex-1 h-2 rounded-xs bg-slate-900 overflow-hidden mr-2 flex items-center">
                        <div
                          className="h-full rounded-xs"
                          style={{
                            width: `${Math.min(100, Math.round((effect.boltLength / 2.6) * 100))}%`,
                            background: `linear-gradient(90deg, ${effect.cssColor}, ${effect.cssGlow})`,
                          }}
                        />
                      </div>
                      {locked ? (
                        <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      ) : selected ? (
                        <Check className="w-4 h-4 text-sky-300 shrink-0" />
                      ) : null}
                    </div>
                    <div className="font-display text-sm font-bold text-white leading-tight">
                      {effect.name}
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5 leading-snug">
                      {locked && reqDef
                        ? `Başarım Gerekli: ${reqDef.title}`
                        : reqDef
                          ? `${effect.description} · Başarım Ödülü`
                          : effect.description}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3. Energy Shield Style & Controls */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
                <Shield className="w-4 h-4 text-sky-300" />
                Enerji Kalkanı Rengi
              </h3>
              <span className="text-xs text-slate-400">
                Q veya Sağ Tık: Aktif Bariyer (%65 Hasar Emilimi) · Çatışma dışı otomatik dolum
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {SHIELD_STYLES.map((style) => {
                const selected = style.id === loadout.shieldStyleId;
                const reqId = style.unlockAchievementId;
                const locked = Boolean(reqId && !unlockedSet.has(reqId));
                const reqDef = reqId ? getAchievementById(reqId) : undefined;
                return (
                  <button
                    key={style.id}
                    type="button"
                    disabled={locked}
                    onClick={() => !locked && onChange({ shieldStyleId: style.id })}
                    className={`text-left p-3.5 rounded-lg border transition-colors ${
                      locked
                        ? 'bg-[#0a101b] border-slate-800 opacity-65 cursor-not-allowed'
                        : selected
                          ? 'bg-[#15243b] border-sky-400 cursor-pointer'
                          : 'bg-[#0d1523] border-slate-700/80 hover:border-slate-500 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span
                        className="w-7 h-2.5 rounded-xs"
                        style={{ backgroundColor: style.cssColor }}
                      />
                      {locked ? (
                        <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      ) : selected ? (
                        <Check className="w-4 h-4 text-sky-300 shrink-0" />
                      ) : null}
                    </div>
                    <div className="font-display text-sm font-bold text-white leading-tight">
                      {style.name}
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5 leading-snug">
                      {locked && reqDef
                        ? `Başarım Gerekli: ${reqDef.title}`
                        : reqDef
                          ? `${style.description} · Başarım Ödülü`
                          : style.description}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-slate-700/70 flex items-center justify-between gap-4 bg-[#0d1523]">
          <span className="text-xs text-slate-400">
            Seçiminiz otomatik olarak kaydedilir.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 font-display font-bold text-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            Tamamla ve Dön
          </button>
        </div>
      </div>
    </div>
  );
};
