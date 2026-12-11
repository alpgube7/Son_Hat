import React, { useEffect, useRef, useState } from 'react';
import {
  Backpack,
  Crosshair,
  Package,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Shield,
  Wind,
  X,
} from 'lucide-react';
import type { HudSnapshot } from '../game/types';

interface TouchControlsProps {
  hud: HudSnapshot;
  onMove: (x: number, y: number) => void;
  onLookDelta: (dx: number, dy: number) => void;
  onFireChange: (active: boolean) => void;
  onDash: () => void;
  onToggleShield: () => void;
  onRelayAction: () => void;
  onToggleInventory: () => void;
  onPickupLoot: () => void;
  onReload: () => void;
  onSwitchWeapon: () => void;
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  hud,
  onMove,
  onLookDelta,
  onFireChange,
  onDash,
  onToggleShield,
  onRelayAction,
  onToggleInventory,
  onPickupLoot,
  onReload,
  onSwitchWeapon,
}) => {
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [fireHeld, setFireHeld] = useState(false);
  const [isPortrait, setIsPortrait] = useState(false);
  const [dismissPortraitTip, setDismissPortraitTip] = useState(false);

  const movePointerIdRef = useRef<number | null>(null);
  const moveOriginRef = useRef({ x: 0, y: 0 });
  const lookPointerIdRef = useRef<number | null>(null);
  const lookLastRef = useRef({ x: 0, y: 0 });
  const firePointerIdRef = useRef<number | null>(null);

  useEffect(() => {
    const checkOrientation = () => {
      setIsPortrait(window.innerHeight > window.innerWidth && window.innerWidth < 900);
    };
    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    return () => window.removeEventListener('resize', checkOrientation);
  }, []);

  useEffect(() => {
    const playing =
      hud.phase === 'WAVE1_DEFEND_A' ||
      hud.phase === 'TRANSPORT_TO_B' ||
      hud.phase === 'WAVE2_DEFEND_B' ||
      hud.phase === 'STAGE_COMBAT' ||
      hud.phase === 'BOSS';
    if (!playing || hud.paused || hud.inventoryOpen) {
      movePointerIdRef.current = null;
      lookPointerIdRef.current = null;
      firePointerIdRef.current = null;
      setKnobOffset({ x: 0, y: 0 });
      setFireHeld(false);
      onMove(0, 0);
      onFireChange(false);
    }
  }, [hud.phase, hud.paused, hud.inventoryOpen, onMove, onFireChange]);

  const maxJoyRadius = 42;

  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (movePointerIdRef.current !== null) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    movePointerIdRef.current = e.pointerId;
    const rect = e.currentTarget.getBoundingClientRect();
    moveOriginRef.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    updateJoystick(e.clientX, e.clientY);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (movePointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    updateJoystick(e.clientX, e.clientY);
  };

  const handleJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (movePointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    movePointerIdRef.current = null;
    setKnobOffset({ x: 0, y: 0 });
    onMove(0, 0);
  };

  const updateJoystick = (clientX: number, clientY: number) => {
    const dx = clientX - moveOriginRef.current.x;
    const dy = clientY - moveOriginRef.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxJoyRadius);
    const angle = Math.atan2(dy, dx);
    const ox = Math.cos(angle) * clamped;
    const oy = Math.sin(angle) * clamped;
    setKnobOffset({ x: ox, y: oy });
    onMove(ox / maxJoyRadius, -oy / maxJoyRadius);
  };

  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerIdRef.current !== null) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    lookPointerIdRef.current = e.pointerId;
    lookLastRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    const dx = e.clientX - lookLastRef.current.x;
    const dy = e.clientY - lookLastRef.current.y;
    lookLastRef.current = { x: e.clientX, y: e.clientY };
    onLookDelta(dx, dy);
  };

  const handleLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    lookPointerIdRef.current = null;
  };

  const handleFireDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (!hud.canFire) return;
    if (firePointerIdRef.current !== null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    firePointerIdRef.current = e.pointerId;
    setFireHeld(true);
    onFireChange(true);
  };

  const handleFireUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (firePointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    firePointerIdRef.current = null;
    setFireHeld(false);
    onFireChange(false);
  };

  const relayButtonLabel =
    hud.relayPrompt === 'INSTALL_B'
      ? "B'ye Kur"
      : hud.relayPrompt === 'DROP'
        ? 'Bırak'
        : hud.relayPrompt === 'PICKUP'
          ? 'Röleyi Al'
          : 'Röle';

  const relayActionHighlighted = hud.relayPrompt !== 'NONE';

  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none">
      {isPortrait && !dismissPortraitTip && (
        <div className="pointer-events-auto fixed top-16 left-1/2 -translate-x-1/2 flex items-center gap-3 bg-[#0e1624]/92 border border-sky-400/35 px-3.5 py-2 rounded-lg text-xs text-slate-100 max-w-[90vw]">
          <RotateCcw className="w-4 h-4 text-sky-400 shrink-0" />
          <span>Daha rahat nişan için ekranı yatay çevirebilirsiniz.</span>
          <button
            type="button"
            onClick={() => setDismissPortraitTip(true)}
            aria-label="Öneriyi kapat"
            className="p-1 text-slate-400 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Right-half touch camera drag surface */}
      <div
        onPointerDown={handleLookDown}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookUp}
        onPointerCancel={handleLookUp}
        className="pointer-events-auto fixed top-16 right-0 bottom-0 left-[42%] touch-none"
        aria-label="Kamera ve nişan alanı"
      />

      {/* Left thumb virtual joystick */}
      <div
        onPointerDown={handleJoyDown}
        onPointerMove={handleJoyMove}
        onPointerUp={handleJoyUp}
        onPointerCancel={handleJoyUp}
        className="pointer-events-auto fixed bottom-6 left-6 w-32 h-32 rounded-full bg-[#0d1522]/65 border border-slate-300/30 flex items-center justify-center touch-none"
        aria-label="Hareket kolu"
      >
        <div
          style={{ transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)` }}
          className="w-12 h-12 rounded-full bg-sky-400/80 border-2 border-white/80 shadow-md"
        />
      </div>

      {/* Right-side ergonomic PUBG + tactical action buttons */}
      <div className="pointer-events-none fixed bottom-6 right-5 flex items-end gap-3">
        <div className="flex flex-col gap-2.5 items-end">
          {/* Quick Loot Pickup button when near ground loot */}
          {hud.inventory.nearestLoot && (
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onPickupLoot();
              }}
              className="pointer-events-auto h-11 px-3 rounded-lg bg-amber-400 border border-amber-200 text-slate-950 font-bold text-xs flex items-center gap-1.5 touch-none"
            >
              <Package className="w-4 h-4" />
              Al
            </button>
          )}

          {/* Compact Tactical Row: Bag + Reload + Weapon Swap */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onToggleInventory();
              }}
              className="pointer-events-auto w-12 h-12 rounded-lg bg-[#0e1624]/88 border border-amber-400/45 text-amber-200 text-[10px] font-semibold flex flex-col items-center justify-center gap-0.5 touch-none"
            >
              <Backpack className="w-4 h-4" />
              <span>Çanta</span>
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onSwitchWeapon();
              }}
              className="pointer-events-auto w-12 h-12 rounded-lg bg-[#0e1624]/88 border border-sky-400/45 text-sky-200 text-[10px] font-semibold flex flex-col items-center justify-center gap-0.5 touch-none"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Silah</span>
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onReload();
              }}
              className="pointer-events-auto w-12 h-12 rounded-lg bg-[#0e1624]/88 border border-slate-400/35 text-slate-100 text-[10px] font-semibold flex flex-col items-center justify-center gap-0.5 touch-none"
            >
              <RotateCw className="w-4 h-4" />
              <span>Şarjör</span>
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Relay Action */}
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onRelayAction();
              }}
              className={`pointer-events-auto min-w-[60px] h-13 px-2.5 rounded-xl border font-semibold text-[11px] flex flex-col items-center justify-center gap-0.5 transition-colors touch-none ${
                relayActionHighlighted
                  ? 'bg-sky-500/92 border-sky-200 text-slate-950'
                  : 'bg-[#0e1624]/82 border-slate-400/35 text-slate-200'
              }`}
            >
              <Package className="w-4 h-4" />
              <span className="whitespace-nowrap">{relayButtonLabel}</span>
            </button>

            {/* Energy Shield */}
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onToggleShield();
              }}
              disabled={!hud.canShield}
              className={`pointer-events-auto w-13 h-13 rounded-full border font-semibold text-[10px] flex flex-col items-center justify-center gap-0.5 transition-colors touch-none ${
                hud.shieldActive
                  ? 'bg-sky-400 border-white text-slate-950'
                  : hud.canShield
                    ? 'bg-[#0e1624]/85 border-sky-300/55 text-slate-100'
                    : 'bg-[#0e1624]/55 border-slate-600/40 text-slate-500'
              }`}
            >
              <Shield className="w-4 h-4" />
              <span>Kalkan</span>
            </button>

            {/* Dash */}
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onDash();
              }}
              disabled={!hud.canDash}
              className={`pointer-events-auto w-14 h-14 rounded-full border font-semibold text-[11px] flex flex-col items-center justify-center gap-0.5 transition-colors touch-none ${
                hud.canDash
                  ? 'bg-[#0e1624]/85 border-sky-300/55 text-slate-100'
                  : 'bg-[#0e1624]/55 border-slate-600/40 text-slate-500'
              }`}
            >
              <Wind className="w-4 h-4" />
              <span>Sıyrıl</span>
            </button>
          </div>
        </div>

        {/* Large Primary Fire Button */}
        <button
          type="button"
          onPointerDown={handleFireDown}
          onPointerUp={handleFireUp}
          onPointerCancel={handleFireUp}
          disabled={!hud.canFire}
          className={`pointer-events-auto w-20 h-20 rounded-full border-2 font-bold text-xs flex flex-col items-center justify-center gap-1 transition-colors touch-none ${
            !hud.canFire
              ? 'bg-[#0e1624]/55 border-slate-600/45 text-slate-500'
              : fireHeld
                ? 'bg-amber-400 border-white text-slate-950'
                : 'bg-[#d96b38]/90 border-amber-200/80 text-white'
          }`}
        >
          <Crosshair className="w-6 h-6" />
          <span>Ateş</span>
        </button>
      </div>
    </div>
  );
};
