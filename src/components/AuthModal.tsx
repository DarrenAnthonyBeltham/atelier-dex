'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PublicProfile, RankTier } from '@/types/tcg';

const AVATARS = ['⚡', '🔥', '💧', '🌿', '🔮', '🐉', '👑', '🦊', '👻', '🛡️'];

const TIER_BADGES: Record<RankTier, { label: string; style: string }> = {
  MASTER_BALL: { label: 'Master Ball', style: 'bg-purple-600/25 text-purple-200 border-purple-400/60' },
  ULTRA_BALL: { label: 'Ultra Ball', style: 'bg-[#FFCB05]/20 text-[#FFCB05] border-[#FFCB05]/55' },
  GREAT_BALL: { label: 'Great Ball', style: 'bg-[#2A75BB]/25 text-[#60B4FF] border-[#38BDF8]/50' },
  POKE_BALL: { label: 'Poké Ball', style: 'bg-[#E3350D]/20 text-[#FF7A59] border-[#E3350D]/50' },
};

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: PublicProfile | null;
  guestName: string;
  guestAvatar: string;
  onUserChange: (user: PublicProfile | null) => void;
  onGuestChange: (name: string, avatar: string) => void;
}

function getWinRate(wins: number, losses: number) {
  const total = wins + losses;
  return total === 0 ? 0 : Math.round((wins / total) * 100);
}

export const AuthModal = ({
  isOpen,
  onClose,
  user,
  guestName,
  guestAvatar,
  onUserChange,
  onGuestChange,
}: AuthModalProps) => {
  const router = useRouter();
  const [guestTab, setGuestTab] = useState<'register' | 'login' | 'guest'>('register');
  const [profileTab, setProfileTab] = useState<'stats' | 'friends' | 'edit'>('stats');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState(user?.displayName || guestName);
  const [avatar, setAvatar] = useState(user?.avatar || guestAvatar);
  const [friends, setFriends] = useState<PublicProfile[]>([]);
  const [friendInput, setFriendInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isOpen && user) {
      setDisplayName(user.displayName);
      setAvatar(user.avatar);
      fetch('/api/friends')
        .then((r) => r.json())
        .then((d) => setFriends(d.friends || []))
        .catch(() => {});
    }
  }, [isOpen, user]);

  if (!isOpen) return null;

  const submitAuth = async (action: 'login' | 'register' | 'updateProfile' | 'logout') => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, username, password, displayName, avatar }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || 'Action failed');
        return;
      }
      onUserChange(data.user);
      if (action === 'login' || action === 'register') onClose();
    } catch {
      setError('Network error');
    } finally {
      setBusy(false);
    }
  };

  const handleFriendAction = async (action: 'add' | 'remove', target: string) => {
    if (!target.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/friends', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, username: target }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || 'Could not update friends');
        return;
      }
      setFriends(data.friends || []);
      if (data.user) onUserChange(data.user);
      if (action === 'add') setFriendInput('');
    } finally {
      setBusy(false);
    }
  };

  const challengeFriend = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          visibility: 'FRIENDS_ONLY',
          hostName: user?.displayName || guestName,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || 'Could not create Friends Only room.');
        return;
      }
      const invite = `${window.location.origin}/room/${data.roomId}`;
      navigator.clipboard.writeText(invite).catch(() => {});
      onClose();
      router.push(`/room/${data.roomId}`);
    } catch {
      setError('Network error creating room.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-[#0B1222] border border-white/15 rounded-2xl p-6 text-white shadow-2xl relative max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute top-3 right-4 text-slate-400 hover:text-white text-2xl cursor-pointer"
        >
          &times;
        </button>

        {user ? (
          <div>
            <div className="flex items-center justify-between gap-3 mb-4 pr-6">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-[#FFCB05]/15 border border-[#FFCB05]/50 flex items-center justify-center text-2xl">
                  {user.avatar}
                </div>
                <div>
                  <h2 className="text-xl font-black text-white leading-tight">{user.displayName}</h2>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-xs text-slate-400">@{user.username}</span>
                    <span
                      className={`text-[10px] font-black uppercase px-2 py-0.5 rounded border ${TIER_BADGES[user.tier].style}`}
                    >
                      {TIER_BADGES[user.tier].label}
                    </span>
                  </div>
                </div>
              </div>
              <div className="text-right">
                <div className="text-xl font-black font-mono text-[#FFCB05]">{user.elo}</div>
                <div className="text-[10px] font-bold uppercase text-slate-400">ELO</div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1 bg-[#070B14] p-1 rounded-xl mb-5 text-xs font-bold">
              {(['stats', 'friends', 'edit'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => {
                    setProfileTab(t);
                    setError(null);
                  }}
                  className={`py-2 rounded-lg capitalize cursor-pointer ${
                    profileTab === t ? 'bg-[#FFCB05] text-[#070B14]' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {t === 'stats' ? '📊 Stats' : t === 'friends' ? `👥 Friends (${friends.length})` : '✎ Edit'}
                </button>
              ))}
            </div>

            {profileTab === 'stats' && (
              <div className="space-y-4">
                {(() => {
                  const total = user.wins + user.losses;
                  const winPct = getWinRate(user.wins, user.losses);
                  return (
                    <>
                      <div className="grid grid-cols-4 gap-2 text-center">
                        <div className="bg-[#070B14] border border-white/10 rounded-xl p-3">
                          <div className="text-xl font-black text-emerald-400">{user.wins}</div>
                          <div className="text-[10px] uppercase text-slate-400 font-bold">Wins</div>
                        </div>
                        <div className="bg-[#070B14] border border-white/10 rounded-xl p-3">
                          <div className="text-xl font-black text-rose-400">{user.losses}</div>
                          <div className="text-[10px] uppercase text-slate-400 font-bold">Losses</div>
                        </div>
                        <div className="bg-[#070B14] border border-white/10 rounded-xl p-3">
                          <div className="text-xl font-black text-[#FFCB05]">{winPct}%</div>
                          <div className="text-[10px] uppercase text-slate-400 font-bold">Win Rate</div>
                        </div>
                        <div className="bg-[#070B14] border border-white/10 rounded-xl p-3">
                          <div className="text-xl font-black text-sky-400">🔥 {user.winStreak}</div>
                          <div className="text-[10px] uppercase text-slate-400 font-bold">Streak</div>
                        </div>
                      </div>

                      <div className="bg-[#070B14] border border-white/10 rounded-xl p-3">
                        <div className="flex justify-between text-xs mb-1.5">
                          <span className="text-slate-400 font-semibold">
                            Total Battles: <strong className="text-white">{total}</strong>
                          </span>
                          <span className="text-slate-400 font-semibold">
                            Best Streak: <strong className="text-[#FFCB05]">{user.bestStreak}</strong>
                          </span>
                        </div>
                        <div className="w-full h-2.5 bg-rose-500/40 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-emerald-500 to-[#FFCB05] transition-all"
                            style={{ width: `${total === 0 ? 50 : winPct}%` }}
                          />
                        </div>
                      </div>

                      <div>
                        <h3 className="text-xs font-bold uppercase text-slate-400 mb-2">
                          Recent Match History
                        </h3>
                        {user.matchHistory.length === 0 ? (
                          <p className="text-xs text-slate-500 italic bg-[#070B14] p-4 rounded-xl text-center">
                            Finish a battle to record your Win/Loss & ELO history!
                          </p>
                        ) : (
                          <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                            {user.matchHistory.map((m) => (
                              <div
                                key={m.id}
                                className="flex items-center justify-between bg-[#070B14] border border-white/10 px-3 py-2 rounded-lg text-xs"
                              >
                                <span>
                                  vs <strong className="text-white">{m.opponentName}</strong>
                                </span>
                                <div className="flex items-center gap-2">
                                  {typeof m.eloDelta === 'number' && (
                                    <span
                                      className={`font-mono font-bold text-[10px] ${
                                        m.eloDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                                      }`}
                                    >
                                      {m.eloDelta >= 0 ? `+${m.eloDelta}` : m.eloDelta} ELO
                                    </span>
                                  )}
                                  <span
                                    className={`font-black px-2 py-0.5 rounded-full text-[10px] ${
                                      m.result === 'WIN'
                                        ? 'bg-emerald-500/20 text-emerald-300'
                                        : 'bg-rose-500/20 text-rose-300'
                                    }`}
                                  >
                                    {m.result}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </>
                  );
                })()}
              </div>
            )}

            {profileTab === 'friends' && (
              <div className="space-y-4">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleFriendAction('add', friendInput);
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={friendInput}
                    onChange={(e) => setFriendInput(e.target.value)}
                    placeholder="Add friend by @username..."
                    className="flex-1 px-3 py-2 rounded-xl bg-[#070B14] border border-white/15 text-xs focus:outline-none focus:border-[#FFCB05]"
                  />
                  <button
                    disabled={busy}
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#FFCB05] text-[#070B14] font-black text-xs cursor-pointer"
                  >
                    + Add
                  </button>
                </form>

                {error && <p className="text-xs text-rose-400">{error}</p>}

                {friends.length === 0 ? (
                  <p className="text-xs text-slate-500 italic bg-[#070B14] p-6 rounded-xl text-center">
                    No friends added yet. Share your username <strong className="text-[#FFCB05]">@{user.username}</strong> so friends can add you!
                  </p>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                    {friends.map((f) => {
                      const wr = getWinRate(f.wins, f.losses);
                      return (
                        <div
                          key={f.username}
                          className="flex items-center justify-between bg-[#070B14] border border-white/10 p-3 rounded-xl"
                        >
                          <div className="flex items-center gap-2.5">
                            <span className="text-2xl">{f.avatar}</span>
                            <div>
                              <div className="text-sm font-bold text-white flex items-center gap-1.5">
                                {f.displayName}
                                <span className="text-[10px] font-mono text-[#FFCB05]">
                                  {f.elo || 1000}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-400">
                                @{f.username} ·{' '}
                                <span className="text-emerald-400">{f.wins}W</span> /{' '}
                                <span className="text-rose-400">{f.losses}L</span> ({wr}%)
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              disabled={busy}
                              onClick={challengeFriend}
                              title="Creates Friends Only 5-letter room & copies invite link"
                              className="px-2.5 py-1.5 rounded-lg bg-[#2A75BB] hover:bg-[#3585D1] text-[11px] font-bold cursor-pointer disabled:opacity-50"
                            >
                              ⚔️ Battle
                            </button>
                            <button
                              disabled={busy}
                              onClick={() => handleFriendAction('remove', f.username)}
                              className="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-600/30 text-slate-400 hover:text-rose-300 text-[11px] cursor-pointer"
                            >
                              ✕
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {profileTab === 'edit' && (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-400 mb-1">
                    Display Name
                  </label>
                  <input
                    type="text"
                    maxLength={20}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#070B14] border border-white/15 focus:border-[#FFCB05] focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {AVATARS.map((icon) => (
                    <button
                      key={icon}
                      type="button"
                      onClick={() => setAvatar(icon)}
                      className={`py-2 rounded-xl text-xl border cursor-pointer ${
                        avatar === icon ? 'bg-[#FFCB05]/20 border-[#FFCB05]' : 'bg-slate-800 border-slate-700'
                      }`}
                    >
                      {icon}
                    </button>
                  ))}
                </div>
                {error && <p className="text-xs text-rose-400">{error}</p>}
                <div className="flex gap-2">
                  <button
                    disabled={busy}
                    onClick={() => submitAuth('updateProfile')}
                    className="flex-1 py-2.5 rounded-xl bg-[#FFCB05] text-[#070B14] font-black cursor-pointer"
                  >
                    Save Profile
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => submitAuth('logout')}
                    className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-rose-600/30 border border-slate-700 text-rose-300 text-sm font-bold cursor-pointer"
                  >
                    Log Out
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div>
            <h2 className="text-xl font-black text-white mb-4">Trainer Account</h2>
            <div className="grid grid-cols-3 gap-1 bg-[#070B14] p-1 rounded-xl mb-5 text-xs font-bold">
              {(['register', 'login', 'guest'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => {
                    setGuestTab(t);
                    setError(null);
                  }}
                  className={`py-2 rounded-lg cursor-pointer ${
                    guestTab === t ? 'bg-[#FFCB05] text-[#070B14]' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {t === 'register' ? 'Sign Up' : t === 'login' ? 'Log In' : 'Quick Rename'}
                </button>
              ))}
            </div>

            {guestTab === 'guest' ? (
              <div className="space-y-4">
                <input
                  type="text"
                  maxLength={20}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Enter display name..."
                  className="w-full px-3 py-2.5 rounded-xl bg-[#070B14] border border-white/15 focus:border-[#FFCB05] focus:outline-none"
                />
                <div className="grid grid-cols-5 gap-2">
                  {AVATARS.map((icon) => (
                    <button
                      key={icon}
                      type="button"
                      onClick={() => setAvatar(icon)}
                      className={`py-2 rounded-xl text-xl border cursor-pointer ${
                        avatar === icon ? 'bg-[#FFCB05]/20 border-[#FFCB05]' : 'bg-slate-800 border-slate-700'
                      }`}
                    >
                      {icon}
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => {
                    if (displayName.trim()) {
                      onGuestChange(displayName.trim(), avatar);
                      onClose();
                    }
                  }}
                  className="w-full py-2.5 rounded-xl bg-[#2A75BB] text-white font-black cursor-pointer"
                >
                  Save Nickname
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Username (e.g. red_champ)"
                  className="w-full px-3 py-2.5 rounded-xl bg-[#070B14] border border-white/15 focus:border-[#FFCB05] focus:outline-none"
                />
                {guestTab === 'register' && (
                  <input
                    type="text"
                    maxLength={20}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Display Name"
                    className="w-full px-3 py-2.5 rounded-xl bg-[#070B14] border border-white/15 focus:border-[#FFCB05] focus:outline-none"
                  />
                )}
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password"
                  className="w-full px-3 py-2.5 rounded-xl bg-[#070B14] border border-white/15 focus:border-[#FFCB05] focus:outline-none"
                />
                {guestTab === 'register' && (
                  <div className="grid grid-cols-5 gap-1.5 pt-1">
                    {AVATARS.map((icon) => (
                      <button
                        key={icon}
                        type="button"
                        onClick={() => setAvatar(icon)}
                        className={`py-1.5 rounded-lg text-lg border cursor-pointer ${
                          avatar === icon ? 'bg-[#FFCB05]/20 border-[#FFCB05]' : 'bg-slate-800 border-slate-700'
                        }`}
                      >
                        {icon}
                      </button>
                    ))}
                  </div>
                )}
                {error && <p className="text-xs text-rose-400">{error}</p>}
                <button
                  disabled={busy}
                  onClick={() => submitAuth(guestTab)}
                  className="w-full py-3 rounded-xl bg-[#E3350D] hover:bg-[#F0441C] text-white font-black uppercase tracking-wider text-xs cursor-pointer"
                >
                  {busy ? 'Please wait...' : guestTab === 'register' ? 'Create Trainer Account' : 'Log In'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};