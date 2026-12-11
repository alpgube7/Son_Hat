import React from 'react';
import type { HudSnapshot } from '../game/types';

interface MinimapRadarProps {
  hud: HudSnapshot;
}

const SQUAD_COLORS = ['#38bdf8', '#34d399', '#fbbf24', '#f472b6'];

export const MinimapRadar: React.FC<MinimapRadarProps> = ({ hud }) => {
  const { minimap, squadMembers } = hud;
  const width = Math.max(10, minimap.maxX - minimap.minX);
  const depth = Math.max(10, minimap.maxZ - minimap.minZ);
  const pad = 6;
  const size = 148;
  const inner = size - pad * 2;

  // Preserve aspect ratio centered inside the square radar viewport
  const scale = Math.min(inner / width, inner / depth);
  const drawW = width * scale;
  const drawH = depth * scale;
  const offsetX = pad + (inner - drawW) * 0.5;
  const offsetY = pad + (inner - drawH) * 0.5;

  const toX = (worldX: number) => offsetX + (worldX - minimap.minX) * scale;
  const toY = (worldZ: number) => offsetY + (worldZ - minimap.minZ) * scale;

  const px = toX(minimap.playerX);
  const py = toY(minimap.playerZ);

  // Player yaw: 0 looks toward -Z (up on minimap)
  const fx = -Math.sin(minimap.playerYaw);
  const fz = -Math.cos(minimap.playerYaw);
  const coneLen = 14;
  const perpX = -fz;
  const perpZ = fx;
  const coneLeftX = px + fx * coneLen + perpX * 6;
  const coneLeftY = py + fz * coneLen + perpZ * 6;
  const coneRightX = px + fx * coneLen - perpX * 6;
  const coneRightY = py + fz * coneLen - perpZ * 6;

  return (
    <div className="bg-[#0b1322]/90 border border-slate-400/25 rounded-lg p-1.5 w-[162px] select-none">
      <div className="flex items-center justify-between px-1 pb-1 text-[10px] font-mono-num text-slate-300">
        <span className="font-semibold text-sky-300 tracking-wide">RADAR</span>
        <span className="text-slate-400">
          {Math.round(width)}×{Math.round(depth)}m
        </span>
      </div>

      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="block rounded bg-[#070d18] border border-slate-700/70"
        aria-label="Taktik harita radarı"
      >
        {/* Arena footprint */}
        <rect
          x={offsetX}
          y={offsetY}
          width={drawW}
          height={drawH}
          fill="#0c1628"
          stroke="#334155"
          strokeWidth={1}
        />

        {/* Subtle grid crosshairs */}
        <line
          x1={offsetX + drawW * 0.5}
          y1={offsetY}
          x2={offsetX + drawW * 0.5}
          y2={offsetY + drawH}
          stroke="#1e293b"
          strokeWidth={0.7}
          strokeDasharray="2 3"
        />
        <line
          x1={offsetX}
          y1={offsetY + drawH * 0.5}
          x2={offsetX + drawW}
          y2={offsetY + drawH * 0.5}
          stroke="#1e293b"
          strokeWidth={0.7}
          strokeDasharray="2 3"
        />

        {/* Labyrinth & arena walls */}
        {minimap.walls.map((w, idx) => {
          const rx = toX(w.minX);
          const ry = toY(w.minZ);
          const rw = Math.max(1.8, (w.maxX - w.minX) * scale);
          const rh = Math.max(1.8, (w.maxZ - w.minZ) * scale);
          return (
            <rect
              key={idx}
              x={rx}
              y={ry}
              width={rw}
              height={rh}
              fill="#334155"
              stroke="#64748b"
              strokeWidth={0.45}
            />
          );
        })}

        {/* Socket A & Socket B markers */}
        <g>
          <rect
            x={toX(minimap.socketAX) - 3.5}
            y={toY(minimap.socketAZ) - 3.5}
            width={7}
            height={7}
            fill="none"
            stroke="#38bdf8"
            strokeWidth={1.1}
          />
          <rect
            x={toX(minimap.socketBX) - 3.5}
            y={toY(minimap.socketBZ) - 3.5}
            width={7}
            height={7}
            fill="none"
            stroke="#34d399"
            strokeWidth={1.1}
          />
        </g>

        {/* Field Heal / Power stations */}
        {minimap.stations.map((s, idx) => (
          <rect
            key={`st-${idx}`}
            x={toX(s.x) - 2.2}
            y={toY(s.z) - 2.2}
            width={4.4}
            height={4.4}
            fill={s.kind === 'heal' ? '#10b981' : '#f59e0b'}
          />
        ))}

        {/* High-tier loot drops */}
        {minimap.lootSpots.map((l, idx) => (
          <rect
            key={`lt-${idx}`}
            x={toX(l.x) - 1.5}
            y={toY(l.z) - 1.5}
            width={3}
            height={3}
            fill={l.tier >= 3 ? '#facc15' : '#38bdf8'}
            opacity={0.85}
          />
        ))}

        {/* Active Relay core */}
        <circle
          cx={toX(minimap.relayX)}
          cy={toY(minimap.relayZ)}
          r={2.8}
          fill="#22d3ee"
          stroke="#e0f2fe"
          strokeWidth={0.7}
        />

        {/* Enemies & Boss */}
        {minimap.enemies.map((e, idx) =>
          e.isBoss ? (
            <polygon
              key={`en-${idx}`}
              points={`${toX(e.x)},${toY(e.z) - 4.5} ${toX(e.x) + 4.5},${toY(e.z)} ${toX(e.x)},${toY(e.z) + 4.5} ${toX(e.x) - 4.5},${toY(e.z)}`}
              fill="#f43f5e"
              stroke="#fecdd3"
              strokeWidth={0.8}
            />
          ) : (
            <circle
              key={`en-${idx}`}
              cx={toX(e.x)}
              cy={toY(e.z)}
              r={2.1}
              fill="#fb7185"
            />
          ),
        )}

        {/* Squadmates */}
        {squadMembers.map((m) => (
          <circle
            key={m.uid}
            cx={toX(m.x)}
            cy={toY(m.z)}
            r={2.8}
            fill={SQUAD_COLORS[m.slotIndex % SQUAD_COLORS.length]}
            stroke="#0f172a"
            strokeWidth={0.8}
          />
        ))}

        {/* Player View Cone & Dot */}
        <polygon
          points={`${px},${py} ${coneLeftX},${coneLeftY} ${coneRightX},${coneRightY}`}
          fill="#38bdf8"
          opacity={0.28}
        />
        <circle
          cx={px}
          cy={py}
          r={3.1}
          fill="#f8fafc"
          stroke="#0284c7"
          strokeWidth={1.1}
        />
      </svg>

      <div className="flex items-center justify-between px-1 pt-1 text-[10px] text-slate-400">
        <span className="flex items-center gap-1">
          <span className="inline-block w-1.5 h-1.5 bg-rose-400" />
          Düşman
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block w-1.5 h-1.5 bg-amber-300" />
          Ganimet
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block w-1.5 h-1.5 bg-cyan-300" />
          Röle
        </span>
      </div>
    </div>
  );
};
