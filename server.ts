import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface SquadPlayerState {
  uid: string;
  displayName: string;
  level: number;
  slotIndex: number;
  isHost: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  moveSpeedRatio: number;
  isDashing: boolean;
  isCarrying: boolean;
  shieldActive: boolean;
  weaponId: string;
  fireRecoil: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  helmetTier: number;
  vestTier: number;
  alive: boolean;
  skinId?: string;
  effectId?: string;
  shieldStyleId?: string;
}

interface ConnectedClient {
  ws: WebSocket;
  roomId: string;
  uid: string;
  state: SquadPlayerState;
}

interface RoomSession {
  roomId: string;
  mapId: string;
  started: boolean;
  clients: Map<string, ConnectedClient>;
}

const rooms = new Map<string, RoomSession>();

function getDifficultyMult(count: number): number {
  const c = Math.max(1, Math.min(4, count));
  if (c === 1) return 1.0;
  if (c === 2) return 1.45;
  if (c === 3) return 1.95;
  return 2.5;
}

function sendSafe(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoom(room: RoomSession, payload: unknown, excludeUid?: string): void {
  const encoded = JSON.stringify(payload);
  for (const [uid, client] of room.clients.entries()) {
    if (excludeUid && uid === excludeUid) continue;
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(encoded);
    }
  }
}

function broadcastRoster(room: RoomSession): void {
  const players = Array.from(room.clients.values()).map((c) => c.state);
  const playerCount = players.length;
  broadcastRoom(room, {
    type: 'room:roster',
    roomId: room.roomId,
    mapId: room.mapId,
    started: room.started,
    playerCount,
    difficultyMult: getDifficultyMult(playerCount),
    players,
  });
}

function pickSlotIndex(room: RoomSession): number {
  const used = new Set(Array.from(room.clients.values()).map((c) => c.state.slotIndex));
  for (let i = 0; i < 4; i++) {
    if (!used.has(i)) return i;
  }
  return 0;
}

async function startServer(): Promise<void> {
  const app = express();
  const server = http.createServer(app);
  const PORT = Number(process.env.PORT) || 3000;

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeRooms: rooms.size });
  });

  // WebSocket server mounted on the same HTTP server on /ws
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    let activeClient: ConnectedClient | null = null;

    const detachClient = () => {
      if (!activeClient) return;
      const room = rooms.get(activeClient.roomId);
      if (room) {
        const existing = room.clients.get(activeClient.uid);
        if (existing && existing.ws === ws) {
          room.clients.delete(activeClient.uid);
          broadcastRoom(room, {
            type: 'player:left',
            uid: activeClient.uid,
            displayName: activeClient.state.displayName,
          });
          if (room.clients.size === 0) {
            rooms.delete(room.roomId);
          } else {
            // Reassign host if host disconnected
            const hasHost = Array.from(room.clients.values()).some((c) => c.state.isHost);
            if (!hasHost) {
              const first = room.clients.values().next().value;
              if (first) first.state.isHost = true;
            }
            broadcastRoster(room);
          }
        }
      }
      activeClient = null;
    };

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'join') {
        const roomId = String(msg.roomId || '').slice(0, 80);
        const uid = String(msg.uid || '').slice(0, 128);
        if (!roomId || !uid) return;

        detachClient();

        let room = rooms.get(roomId);
        if (!room) {
          room = {
            roomId,
            mapId: String(msg.mapId || 'labyrinth_mega').slice(0, 48),
            started: false,
            clients: new Map(),
          };
          rooms.set(roomId, room);
        }

        // Enforce 4-player max cap (idempotent if same uid reconnects)
        if (!room.clients.has(uid) && room.clients.size >= 4) {
          sendSafe(ws, { type: 'error', message: 'Oda dolu (4/4).' });
          return;
        }

        const prevSlot = room.clients.get(uid)?.state.slotIndex;
        const slotIndex = prevSlot !== undefined ? prevSlot : pickSlotIndex(room);
        const isHost = Boolean(msg.isHost) || room.clients.size === 0;

        const state: SquadPlayerState = {
          uid,
          displayName: String(msg.displayName || 'Operatif').slice(0, 48),
          level: Math.max(1, Math.min(100, Number(msg.level) || 1)),
          slotIndex,
          isHost,
          x: Number(msg.x) || 0,
          y: 0,
          z: Number(msg.z) || 32,
          yaw: Number(msg.yaw) || 0,
          pitch: 0,
          moveSpeedRatio: 0,
          isDashing: false,
          isCarrying: false,
          shieldActive: false,
          weaponId: String(msg.weaponId || 'ar_pulse'),
          fireRecoil: 0,
          hp: Number(msg.hp) || 100,
          maxHp: Number(msg.maxHp) || 100,
          shield: Number(msg.shield) || 85,
          maxShield: Number(msg.maxShield) || 85,
          helmetTier: Number(msg.helmetTier) || 1,
          vestTier: Number(msg.vestTier) || 1,
          alive: true,
          skinId: typeof msg.skinId === 'string' ? msg.skinId : undefined,
          effectId: typeof msg.effectId === 'string' ? msg.effectId : undefined,
          shieldStyleId: typeof msg.shieldStyleId === 'string' ? msg.shieldStyleId : undefined,
        };

        activeClient = { ws, roomId, uid, state };
        room.clients.set(uid, activeClient);
        broadcastRoster(room);
        return;
      }

      if (!activeClient) return;
      const room = rooms.get(activeClient.roomId);
      if (!room) return;

      if (type === 'player:state') {
        const s = activeClient.state;
        s.x = Number(msg.x) || s.x;
        s.y = Number(msg.y) || 0;
        s.z = Number(msg.z) || s.z;
        s.yaw = Number(msg.yaw) || 0;
        s.pitch = Number(msg.pitch) || 0;
        s.moveSpeedRatio = Number(msg.moveSpeedRatio) || 0;
        s.isDashing = Boolean(msg.isDashing);
        s.isCarrying = Boolean(msg.isCarrying);
        s.shieldActive = Boolean(msg.shieldActive);
        if (typeof msg.weaponId === 'string') s.weaponId = msg.weaponId;
        s.fireRecoil = Number(msg.fireRecoil) || 0;
        s.hp = Number(msg.hp) ?? s.hp;
        s.maxHp = Number(msg.maxHp) || s.maxHp;
        s.shield = Number(msg.shield) ?? s.shield;
        s.maxShield = Number(msg.maxShield) || s.maxShield;
        s.helmetTier = Number(msg.helmetTier) || 0;
        s.vestTier = Number(msg.vestTier) || 0;
        s.alive = msg.alive !== false;

        broadcastRoom(
          room,
          {
            type: 'player:state',
            player: s,
          },
          activeClient.uid,
        );
      } else if (type === 'player:shot') {
        broadcastRoom(
          room,
          {
            type: 'player:shot',
            uid: activeClient.uid,
            ox: Number(msg.ox) || 0,
            oy: Number(msg.oy) || 1.3,
            oz: Number(msg.oz) || 0,
            dx: Number(msg.dx) || 0,
            dy: Number(msg.dy) || 0,
            dz: Number(msg.dz) || -1,
            weaponId: String(msg.weaponId || 'ar_pulse'),
            effectId: typeof msg.effectId === 'string' ? msg.effectId : 'cyan_pulse',
          },
          activeClient.uid,
        );
      } else if (type === 'room:start' && activeClient.state.isHost) {
        room.started = true;
        if (typeof msg.mapId === 'string') {
          room.mapId = msg.mapId.slice(0, 48);
        }
        broadcastRoom(room, {
          type: 'room:start',
          roomId: room.roomId,
          mapId: room.mapId,
          playerCount: room.clients.size,
          difficultyMult: getDifficultyMult(room.clients.size),
        });
      } else if (type === 'mission:sync' && activeClient.state.isHost) {
        broadcastRoom(
          room,
          {
            type: 'mission:sync',
            stage: Number(msg.stage) || 1,
            phase: String(msg.phase || 'WAVE1_DEFEND_A'),
            relayCharge: Number(msg.relayCharge) || 0,
            relayHp: Number(msg.relayHp) || 100,
            bossHp: Number(msg.bossHp) || 0,
            enemiesRemaining: Number(msg.enemiesRemaining) || 0,
          },
          activeClient.uid,
        );
      } else if (type === 'squad:assist_damage') {
        broadcastRoom(
          room,
          {
            type: 'squad:assist_damage',
            fromUid: activeClient.uid,
            damage: Math.max(1, Math.min(200, Number(msg.damage) || 20)),
            target: msg.target === 'boss' ? 'boss' : 'enemy',
            tx: Number(msg.tx) || 0,
            tz: Number(msg.tz) || 0,
          },
          activeClient.uid,
        );
      } else if (type === 'leave') {
        detachClient();
      }
    });

    ws.on('close', detachClient);
    ws.on('error', detachClient);
  });

  // Vite dev middleware or production static bundle
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Son Hat: Sektör 07 sunucusu port ${PORT} üzerinde aktif.`);
  });
}

void startServer();
