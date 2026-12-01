'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PublicProfile } from '@/types/tcg';

const AVATARS = ['⚡', '🔥', '💧', '🌿', '🔮', '🐉', '👑', '🦊', '👻', '🛡️'];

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

  const challengeFriend = () => {
    const newRoom = Math.random().toString(36).substring(2, 8).toUpperCase();
    const invite = `${window.location.origin}/room/${newRoom}?player=2`;
    navigator.clipboard.writeText(invite).catch(() => {});
    onClose();
    router.push(`/room/${newRoom}?player=1`);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-slate-900 border border-slate-700 rounded-2xl p-6 text-white shadow-2xl relative max-h-[90vh] overflow-y-auto"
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
            {/* Profile Header */}
            <div className="flex items-center gap-3 mb-4">
              <div className="w-12 h-12 rounded-2xl bg-amber-400/15 border border-amber-400/50 flex items-center justify-center text-2xl">
                {user.avatar}
              </div>
              <div>
                <h2 className="text-xl font-black text-white leading-tight">{user.displayName}</h2>
                <p className="text-xs text-slate-400">@{user.username}</p>
              </div>
            </div>

            {/* Tabs */}
            <div className="grid grid-cols-3 gap-1 bg-slate-950 p-1 rounded-xl mb-5 text-xs font-bold">
              {(['stats', 'friends', 'edit'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => {
                    setProfileTab(t);
                    setError(null);
                  }}
                  className={`py-2 rounded-lg capitalize cursor-pointer ${
                    profileTab === t ? 'bg-amber-400 text-slate-950' : 'text-slate-400 hover:text-white'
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
                        <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                          <div className="text-xl font-black text-emerald-400">{user.wins}</div>
                          <div className="text-[10px] uppercase text-slate-400 font-bold">Wins</div>
                        </div>
                        <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                          <div className="text-xl font-black text-rose-400">{user.losses}</div>
                          <div className="text-[10px] uppercase text-slate-400 font-bold">Losses</div>
                        </div>
                        <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                          <div className="text-xl font-black text-amber-400">{winPct}%</div>
                          <div className="text-[10px] uppercase text-slate-400 font-bold">Win Rate</div>
                        </div>
                        <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                          <div className="text-xl font-black text-sky-400">🔥 {user.winStreak}</div>
                          <div className="text-[10px] uppercase text-slate-400 font-bold">Streak</div>
                        </div>
                      </div>

                      {/* Win Rate Progress Bar */}
                      <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                        <div className="flex justify-between text-xs mb-1.5">
                          <span className="text-slate-400 font-semibold">
                            Total Battles: <strong className="text-white">{total}</strong>
                          </span>
                          <span className="text-slate-400 font-semibold">
                            Best Streak: <strong className="text-amber-300">{user.bestStreak}</strong>
                          </span>
                        </div>
                        <div className="w-full h-2.5 bg-rose-500/40 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-emerald-500 to-amber-400 transition-all"
                            style={{ width: `${total === 0 ? 50 : winPct}%` }}
                          />
                        </div>
                      </div>

                      {/* Recent Matches */}
                      <div>
                        <h3 className="text-xs font-bold uppercase text-slate-400 mb-2">
                          Recent Match History
                        </h3>
                        {user.matchHistory.length === 0 ? (
                          <p className="text-xs text-slate-500 italic bg-slate-950 p-4 rounded-xl text-center">
                            Finish a battle to record your Win/Loss stats!
                          </p>
                        ) : (
                          <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                            {user.matchHistory.map((m) => (
                              <div
                                key={m.id}
                                className="flex items-center justify-between bg-slate-950 border border-slate-800 px-3 py-2 rounded-lg text-xs"
                              >
                                <span>
                                  vs <strong className="text-white">{m.opponentName}</strong>
                                </span>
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
                    className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs focus:outline-none focus:border-amber-400"
                  />
                  <button
                    disabled={busy}
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-amber-400 text-slate-950 font-black text-xs cursor-pointer"
                  >
                    + Add
                  </button>
                </form>

                {error && <p className="text-xs text-rose-400">{error}</p>}

                {friends.length === 0 ? (
                  <p className="text-xs text-slate-500 italic bg-slate-950 p-6 rounded-xl text-center">
                    No friends added yet. Share your username <strong className="text-amber-300">@{user.username}</strong> so friends can add you!
                  </p>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                    {friends.map((f) => {
                      const wr = getWinRate(f.wins, f.losses);
                      return (
                        <div
                          key={f.username}
                          className="flex items-center justify-between bg-slate-950 border border-slate-800 p-3 rounded-xl"
                        >
                          <div className="flex items-center gap-2.5">
                            <span className="text-2xl">{f.avatar}</span>
                            <div>
                              <div className="text-sm font-bold text-white">{f.displayName}</div>
                              <div className="text-[11px] text-slate-400">
                                @{f.username} •{' '}
                                <span className="text-emerald-400">{f.wins}W</span> /{' '}
                                <span className="text-rose-400">{f.losses}L</span> ({wr}%)
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={challengeFriend}
                              title="Creates room & copies invite link"
                              className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-[11px] font-bold cursor-pointer"
                            >
                              ⚔️ Battle
                            </button>
                            <button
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
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-amber-400 focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {AVATARS.map((icon) => (
                    <button
                      key={icon}
                      type="button"
                      onClick={() => setAvatar(icon)}
                      className={`py-2 rounded-xl text-xl border cursor-pointer ${
                        avatar === icon ? 'bg-amber-400/20 border-amber-400' : 'bg-slate-800 border-slate-700'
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
                    className="flex-1 py-2.5 rounded-xl bg-amber-400 text-slate-950 font-black cursor-pointer"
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
          /* Logged-out view: Sign Up / Log In / Quick Guest Name */
          <div>
            <h2 className="text-xl font-black text-white mb-4">Trainer Account</h2>
            <div className="grid grid-cols-3 gap-1 bg-slate-950 p-1 rounded-xl mb-5 text-xs font-bold">
              {(['register', 'login', 'guest'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => {
                    setGuestTab(t);
                    setError(null);
                  }}
                  className={`py-2 rounded-lg cursor-pointer ${
                    guestTab === t ? 'bg-amber-400 text-slate-950' : 'text-slate-400 hover:text-white'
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
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-amber-400 focus:outline-none"
                />
                <div className="grid grid-cols-5 gap-2">
                  {AVATARS.map((icon) => (
                    <button
                      key={icon}
                      type="button"
                      onClick={() => setAvatar(icon)}
                      className={`py-2 rounded-xl text-xl border cursor-pointer ${
                        avatar === icon ? 'bg-amber-400/20 border-amber-400' : 'bg-slate-800 border-slate-700'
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
                  className="w-full py-2.5 rounded-xl bg-sky-500 text-slate-950 font-black cursor-pointer"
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
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-amber-400 focus:outline-none"
                />
                {guestTab === 'register' && (
                  <input
                    type="text"
                    maxLength={20}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Display Name"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-amber-400 focus:outline-none"
                  />
                )}
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password"
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-amber-400 focus:outline-none"
                />
                {guestTab === 'register' && (
                  <div className="grid grid-cols-5 gap-1.5 pt-1">
                    {AVATARS.map((icon) => (
                      <button
                        key={icon}
                        type="button"
                        onClick={() => setAvatar(icon)}
                        className={`py-1.5 rounded-lg text-lg border cursor-pointer ${
                          avatar === icon ? 'bg-amber-400/20 border-amber-400' : 'bg-slate-800 border-slate-700'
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
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-black cursor-pointer"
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