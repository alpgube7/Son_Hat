import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  CheckCircle2,
  Copy,
  Crown,
  Flame,
  LogIn,
  LogOut,
  Map as MapIcon,
  Play,
  Plus,
  RefreshCw,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { COOP_DEFAULT_LEVEL_ID, LEVELS } from '../game/levels';
import {
  type CoopRoomData,
  type PlayerProfileData,
  type RoomMemberData,
  computeDifficultyScaling,
  createCoopRoom,
  joinCoopRoom,
  joinCoopRoomByCode,
  leaveCoopRoom,
  setMemberReady,
  startCoopRoomMatch,
  subscribeActiveCoopRoom,
  subscribeOpenCoopRooms,
  updateCoopRoomMap,
} from '../game/progression';

interface MultiplayerLobbyModalProps {
  user: User | null;
  profile: PlayerProfileData | null;
  activeRoom: CoopRoomData | null;
  onActiveRoomChange: (room: CoopRoomData | null) => void;
  onConnectRoomSocket: (room: CoopRoomData) => void;
  onLaunchMatch: (room: CoopRoomData) => void;
  onDisconnectRoomSocket: () => void;
  onSignInGoogle: () => void;
  onClose: () => void;
}

const SLOT_BADGE_COLORS = [
  'bg-sky-400 text-slate-950',
  'bg-emerald-400 text-slate-950',
  'bg-amber-400 text-slate-950',
  'bg-pink-400 text-slate-950',
];

export const MultiplayerLobbyModal: React.FC<MultiplayerLobbyModalProps> = ({
  user,
  profile,
  activeRoom,
  onActiveRoomChange,
  onConnectRoomSocket,
  onLaunchMatch,
  onDisconnectRoomSocket,
  onSignInGoogle,
  onClose,
}) => {
  const [openRooms, setOpenRooms] = useState<CoopRoomData[]>([]);
  const [members, setMembers] = useState<RoomMemberData[]>([]);
  const [selectedMapId, setSelectedMapId] = useState<string>(COOP_DEFAULT_LEVEL_ID);
  const [joinCode, setJoinCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Subscribe to open rooms when signed in and not yet inside a room
  useEffect(() => {
    if (!user || activeRoom) return;
    const unsub = subscribeOpenCoopRooms((list) => {
      setOpenRooms(list);
    });
    return () => unsub();
  }, [user, activeRoom]);

  // Subscribe to active room & its 4 squad slots
  useEffect(() => {
    if (!user || !activeRoom) {
      setMembers([]);
      return;
    }
    const unsub = subscribeActiveCoopRoom(
      activeRoom.id,
      (updated) => {
        if (!updated) {
          onDisconnectRoomSocket();
          onActiveRoomChange(null);
          return;
        }
        onActiveRoomChange(updated);
        // Non-host members auto-launch when host transitions Firestore room to 'playing'
        if (updated.status === 'playing' && updated.hostUid !== user.uid) {
          onLaunchMatch(updated);
        }
      },
      (list) => setMembers(list),
    );
    return () => unsub();
  }, [user, activeRoom?.id]);

  const handleCreateRoom = async () => {
    if (!user || !profile) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const map = LEVELS.find((l) => l.id === selectedMapId) || LEVELS[LEVELS.length - 1];
      const room = await createCoopRoom(user, profile, map.id, map.name);
      onActiveRoomChange(room);
      onConnectRoomSocket(room);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Oda oluşturulamadı.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinRoom = async (roomId: string) => {
    if (!user || !profile) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const room = await joinCoopRoom(user, profile, roomId);
      onActiveRoomChange(room);
      onConnectRoomSocket(room);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Odaya katılınamadı.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile || !joinCode.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const room = await joinCoopRoomByCode(user, profile, joinCode);
      onActiveRoomChange(room);
      onConnectRoomSocket(room);
      setJoinCode('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Kod ile odaya girilemedi.');
    } finally {
      setBusy(false);
    }
  };

  const handleLeaveRoom = async () => {
    if (!user || !activeRoom) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      onDisconnectRoomSocket();
      await leaveCoopRoom(user.uid, activeRoom);
      onActiveRoomChange(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Odadan çıkılamadı.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleReady = async () => {
    if (!user || !activeRoom) return;
    const me = members.find((m) => m.uid === user.uid);
    const nextReady = !(me?.ready ?? false);
    try {
      await setMemberReady(activeRoom.id, user.uid, nextReady);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Hazır durumu güncellenemedi.');
    }
  };

  const handleMapChange = async (mapId: string) => {
    if (!activeRoom || !user || activeRoom.hostUid !== user.uid) return;
    const map = LEVELS.find((l) => l.id === mapId);
    if (!map) return;
    try {
      await updateCoopRoomMap(activeRoom.id, map.id, map.name);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Harita değiştirilemedi.');
    }
  };

  const handleHostStart = async () => {
    if (!activeRoom || !user || activeRoom.hostUid !== user.uid) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const count = Math.max(1, Math.min(4, members.length || activeRoom.playerCount));
      await startCoopRoomMatch(activeRoom.id, count);
      onLaunchMatch({ ...activeRoom, playerCount: count, status: 'playing' });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Operasyon başlatılamadı.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyCode = () => {
    if (!activeRoom) return;
    navigator.clipboard?.writeText(activeRoom.roomCode).catch(() => {});
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  const scaling = computeDifficultyScaling(
    activeRoom ? Math.max(1, members.length || activeRoom.playerCount) : 4,
  );
  const isHost = Boolean(activeRoom && user && activeRoom.hostUid === user.uid);
  const myMember = members.find((m) => m.uid === user?.uid);

  return (
    <div
      className="fixed inset-0 z-40 bg-[#080f1b]/92 flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-label="4 Kişilik Çok Oyunculu Lobi"
    >
      <div className="max-w-5xl w-full max-h-[90vh] bg-[#0f1829] border border-slate-400/25 rounded-xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 sm:px-6 py-4 border-b border-slate-700/75 bg-[#0b1320]">
          <div className="flex items-center gap-3">
            <Users className="w-5 h-5 text-sky-400 shrink-0" />
            <div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-white">
                4 Kişilik Çok Oyunculu Operasyon (Büyük Labirent &amp; Tüm Sektörler)
              </h2>
              <p className="text-xs text-slate-400">
                Google hesabıyla 4 kişilik takımlar kur · Kişi sayısı arttıkça düşman gücü, dalga yoğunluğu ve TP bonusu yükselir
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Lobiyi kapat"
            className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {errorMsg && (
            <div className="rounded-lg border border-rose-400/45 bg-rose-500/12 px-4 py-2.5 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          {/* Require Google Sign-in for 4-player Co-op */}
          {!user || !profile ? (
            <div className="rounded-xl border border-sky-400/35 bg-[#121e33] p-6 sm:p-8 text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-lg bg-sky-500/15 border border-sky-400/35 flex items-center justify-center">
                <Users className="w-7 h-7 text-sky-300" />
              </div>
              <div className="space-y-1.5 max-w-md mx-auto">
                <h3 className="font-display text-xl font-bold text-white">
                  Çok Oyunculu İçin Google ile Bağlan
                </h3>
                <p className="text-sm text-slate-300 leading-relaxed">
                  4 kişilik ortak operasyon odalarına katılmak, oda kodu paylaşmak ve takım arkadaşlarınla dev labirent haritasında savaşmak için Google hesabınla giriş yap.
                </p>
              </div>
              <button
                type="button"
                onClick={onSignInGoogle}
                className="px-6 py-3 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 font-display font-bold text-sm inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                Google Hesabı ile Giriş Yap
              </button>
            </div>
          ) : activeRoom ? (
            /* ACTIVE 4-PLAYER ROOM LOBBY */
            <div className="space-y-5">
              {/* Room Info & Code Strip */}
              <div className="rounded-xl border border-sky-400/40 bg-[#121f35] p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-xs text-sky-300 font-semibold">
                    Aktif Operasyon Odası · Kurucu: {activeRoom.hostName}
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono-num text-2xl font-bold tracking-widest text-white">
                      {activeRoom.roomCode}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 flex items-center gap-1.5 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5 text-sky-300" />
                      {copiedCode ? 'Kopyalandı' : 'Kodu Kopyala'}
                    </button>
                  </div>
                </div>

                {/* Dynamic Difficulty Scaling Readout */}
                <div className="bg-[#0b1322] border border-amber-400/40 rounded-lg px-4 py-2.5 space-y-0.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                    <Flame className="w-4 h-4" />
                    {scaling.label}
                  </div>
                  <div className="text-[11px] font-mono-num text-slate-300">
                    Düşman Canı ×{scaling.enemyHpMult.toFixed(2)} · Sayı ×
                    {scaling.enemyCountMult.toFixed(2)} · Boss ×{scaling.bossHpMult.toFixed(2)} ·
                    <span className="text-emerald-300"> +%{scaling.xpBonusPct} TP</span>
                  </div>
                </div>
              </div>

              {/* Map Selector & Squad Roster */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* 4 Squad Slots */}
                <div className="lg:col-span-7 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-sm font-bold text-slate-100 uppercase tracking-wide">
                      Takım Kadrosu ({members.length}/4 Oyuncu)
                    </h3>
                    <span className="text-xs text-slate-400">
                      Kişi arttıkça harita zorluğu otomatik ölçeklenir
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {[0, 1, 2, 3].map((slotIdx) => {
                      const member = members[slotIdx];
                      return (
                        <div
                          key={slotIdx}
                          className={`rounded-lg border p-3.5 ${
                            member
                              ? 'bg-[#101a2c] border-slate-600/80'
                              : 'bg-[#0b1220] border-dashed border-slate-800'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <span
                              className={`font-mono-num text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                member ? SLOT_BADGE_COLORS[slotIdx] : 'bg-slate-800 text-slate-500'
                              }`}
                            >
                              OPERATİF #{slotIdx + 1}
                            </span>
                            {member && member.uid === activeRoom.hostUid && (
                              <span className="flex items-center gap-1 text-[11px] font-semibold text-amber-300">
                                <Crown className="w-3.5 h-3.5" />
                                Lider
                              </span>
                            )}
                          </div>

                          {member ? (
                            <div className="space-y-1">
                              <div className="font-display text-sm font-bold text-white truncate">
                                {member.displayName}
                              </div>
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-mono-num text-sky-300">
                                  Sv.{member.level} · {member.weaponLabel}
                                </span>
                                <span
                                  className={`font-semibold ${
                                    member.ready ? 'text-emerald-400' : 'text-slate-400'
                                  }`}
                                >
                                  {member.ready ? 'Hazır' : 'Bekliyor'}
                                </span>
                              </div>
                            </div>
                          ) : (
                            <div className="text-xs text-slate-500 py-2">
                              Açık takım yuvası · Oda kodunu paylaş
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Map & Difficulty Reference */}
                <div className="lg:col-span-5 space-y-3">
                  <div className="rounded-lg border border-slate-700/80 bg-[#101a2c] p-3.5 space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-100 uppercase tracking-wide">
                      <MapIcon className="w-4 h-4 text-sky-300" />
                      Operasyon Haritası
                    </div>

                    {isHost ? (
                      <select
                        value={activeRoom.mapId}
                        onChange={(e) => handleMapChange(e.target.value)}
                        className="w-full rounded-lg bg-[#0b1322] border border-slate-600 px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-400"
                      >
                        {LEVELS.map((lvl) => (
                          <option key={lvl.id} value={lvl.id}>
                            Bölüm {lvl.index} · {lvl.name} ({lvl.subtitle})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="rounded-lg bg-[#0b1322] border border-slate-700 px-3 py-2 text-sm font-semibold text-white">
                        {activeRoom.mapName}
                      </div>
                    )}

                    <div className="text-[11px] text-slate-400 leading-relaxed">
                      Varsayılan harita: <strong className="text-sky-300">Büyük Labirent: Omega (92×116m)</strong> — 4 kişilik takım hareketi, koridor pusuları ve hava ikmalleri için tasarlandı.
                    </div>
                  </div>

                  {/* Difficulty Table */}
                  <div className="rounded-lg border border-slate-700/80 bg-[#0c1424] p-3 space-y-1.5 text-[11px]">
                    <div className="font-semibold text-slate-200 flex items-center gap-1.5">
                      <Shield className="w-3.5 h-3.5 text-amber-300" />
                      Oyuncu Sayısına Göre Zorluk Ölçekleme
                    </div>
                    {[1, 2, 3, 4].map((cnt) => {
                      const s = computeDifficultyScaling(cnt);
                      const active = scaling.playerCount === cnt;
                      return (
                        <div
                          key={cnt}
                          className={`flex items-center justify-between font-mono-num px-2 py-1 rounded ${
                            active ? 'bg-sky-500/15 text-sky-200 font-bold' : 'text-slate-400'
                          }`}
                        >
                          <span>{cnt} Oyuncu</span>
                          <span>
                            ×{s.enemyHpMult.toFixed(2)} Can · +{s.xpBonusPct}% TP
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Action Footer */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-700/75">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleLeaveRoom}
                  className="px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 border border-slate-700 hover:border-rose-400/45 text-rose-200 text-xs font-semibold flex items-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  Odadan Ayrıl
                </button>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleToggleReady}
                    className={`px-4 py-2.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                      myMember?.ready
                        ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                        : 'bg-slate-800 border-slate-600 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {myMember?.ready ? 'Hazırım' : 'Hazır İşaretle'}
                  </button>

                  {isHost && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleHostStart}
                      className="px-6 py-2.5 rounded-lg bg-sky-400 hover:bg-sky-300 disabled:opacity-60 text-slate-950 font-display font-bold text-sm flex items-center gap-2 cursor-pointer transition-colors"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      Operasyonu Başlat ({Math.max(1, members.length)} Oyuncu)
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            /* ROOM BROWSER + CREATE / JOIN BY CODE */
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left: Create Room & Join by Code */}
              <div className="lg:col-span-5 space-y-4">
                <div className="rounded-xl border border-sky-400/35 bg-[#121e33] p-4 space-y-3">
                  <div className="flex items-center gap-2 font-display text-base font-bold text-white">
                    <Plus className="w-4 h-4 text-sky-400" />
                    Yeni 4 Kişilik Oda Kur
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs text-slate-300 font-medium block">
                      Başlangıç Haritası
                    </label>
                    <select
                      value={selectedMapId}
                      onChange={(e) => setSelectedMapId(e.target.value)}
                      className="w-full rounded-lg bg-[#0b1322] border border-slate-600 px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-400"
                    >
                      {LEVELS.map((lvl) => (
                        <option key={lvl.id} value={lvl.id}>
                          Bölüm {lvl.index} · {lvl.name}
                          {lvl.id === COOP_DEFAULT_LEVEL_ID ? ' (Önerilen Dev Labirent)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleCreateRoom}
                    className="w-full py-2.5 px-4 rounded-lg bg-sky-400 hover:bg-sky-300 disabled:opacity-60 text-slate-950 font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    {busy ? 'Kuruluyor...' : 'Oda Oluştur'}
                  </button>
                </div>

                {/* Join by Code */}
                <form
                  onSubmit={handleJoinByCode}
                  className="rounded-xl border border-slate-700/80 bg-[#101a2c] p-4 space-y-3"
                >
                  <div className="font-display text-sm font-bold text-slate-100">
                    Oda Koduyla Katıl
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      maxLength={8}
                      placeholder="ÖRN: A7K9P2"
                      className="flex-1 rounded-lg bg-[#0b1322] border border-slate-600 px-3 py-2 font-mono-num text-sm tracking-widest text-white uppercase placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                    />
                    <button
                      type="submit"
                      disabled={busy || joinCode.trim().length < 4}
                      className="px-4 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 disabled:opacity-50 text-slate-950 font-bold text-xs cursor-pointer"
                    >
                      Katıl
                    </button>
                  </div>
                </form>
              </div>

              {/* Right: Live Open Rooms */}
              <div className="lg:col-span-7 flex flex-col rounded-xl border border-slate-700/80 bg-[#0c1424] p-4">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <RefreshCw className="w-4 h-4 text-emerald-400" />
                    <h3 className="font-display text-sm font-bold text-slate-100 uppercase tracking-wide">
                      Açık 4 Kişilik Odalar
                    </h3>
                  </div>
                  <span className="font-mono-num text-xs text-slate-400">
                    {openRooms.length} Oda
                  </span>
                </div>

                <div className="space-y-2.5 flex-1 overflow-y-auto max-h-[340px] pr-1">
                  {openRooms.length === 0 ? (
                    <div className="border border-dashed border-slate-700/80 rounded-lg p-6 text-center text-xs text-slate-400">
                      Şu an bekleyen açık oda yok. Soldan yeni bir Büyük Labirent odası kurup arkadaşlarını davet edebilirsin.
                    </div>
                  ) : (
                    openRooms.map((room) => {
                      const roomScaling = computeDifficultyScaling(room.playerCount);
                      const isFull = room.playerCount >= 4;
                      return (
                        <div
                          key={room.id}
                          className="rounded-lg border border-slate-700/80 bg-[#111c30] p-3 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono-num text-xs font-bold text-sky-300">
                                #{room.roomCode}
                              </span>
                              <span className="font-display text-sm font-bold text-white truncate">
                                {room.mapName}
                              </span>
                            </div>
                            <div className="text-xs text-slate-400 mt-0.5 flex flex-wrap items-center gap-2">
                              <span>Kurucu: {room.hostName}</span>
                              <span>·</span>
                              <span className="font-mono-num text-amber-300">
                                {roomScaling.label}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            <span className="font-mono-num text-xs font-bold text-slate-200">
                              {room.playerCount}/4
                            </span>
                            <button
                              type="button"
                              disabled={busy || isFull}
                              onClick={() => handleJoinRoom(room.id)}
                              className="px-3.5 py-1.5 rounded-md bg-sky-400 hover:bg-sky-300 disabled:bg-slate-700 disabled:text-slate-500 text-slate-950 font-bold text-xs cursor-pointer"
                            >
                              {isFull ? 'Dolu' : 'Katıl'}
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
