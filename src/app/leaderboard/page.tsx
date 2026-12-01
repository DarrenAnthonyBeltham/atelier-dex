'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { LeaderboardEntry, PublicProfile, RankTier } from '@/types/tcg';

const TIER_UI: Record<RankTier, { label: string; pill: string; min: string }> = {
  MASTER_BALL: {
    label: 'Master Ball',
    pill: 'bg-purple-600/25 text-purple-200 border-purple-400/60',
    min: '1600+ ELO',
  },
  ULTRA_BALL: {
    label: 'Ultra Ball',
    pill: 'bg-[#FFCB05]/20 text-[#FFCB05] border-[#FFCB05]/55',
    min: '1350+ ELO',
  },
  GREAT_BALL: {
    label: 'Great Ball',
    pill: 'bg-[#2A75BB]/25 text-[#60B4FF] border-[#38BDF8]/50',
    min: '1150+ ELO',
  },
  POKE_BALL: {
    label: 'Poké Ball',
    pill: 'bg-[#E3350D]/20 text-[#FF7A59] border-[#E3350D]/50',
    min: '0+ ELO',
  },
};

type ViewerWithRank = PublicProfile & { rank: number | null };

export default function LeaderboardPage() {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [viewer, setViewer] = useState<ViewerWithRank | null>(null);
  const [tierFilter, setTierFilter] = useState<RankTier | 'ALL'>('ALL');
  const [loading, setLoading] = useState(true);

  const fetchLeaderboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/leaderboard', { cache: 'no-store' });
      const data = await res.json();
      setEntries(data.entries || []);
      setViewer(data.viewer || null);
    } catch {
      setEntries([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLeaderboard();
  }, [fetchLeaderboard]);

  const filtered = useMemo(() => {
    if (tierFilter === 'ALL') return entries;
    return entries.filter((e) => e.tier === tierFilter);
  }, [entries, tierFilter]);

  const podium = filtered.slice(0, 3);

  return (
    <main className="relative min-h-screen bg-[#070B14] text-white pb-20 overflow-x-hidden">
      <div
        className="pointer-events-none fixed inset-0 opacity-[0.14]"
        style={{
          backgroundImage: 'radial-gradient(rgba(148, 163, 184, 0.35) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
        }}
      />

      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#070B14]/88 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-3.5 sm:px-6 h-16 flex items-center justify-between gap-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider px-3 py-2 rounded-lg bg-[#11182B] hover:bg-[#19233D] border border-white/10 text-slate-200 hover:text-[#FFCB05] whitespace-nowrap shrink-0"
          >
            <span>←</span>
            <span className="sm:hidden">Lobby</span>
            <span className="hidden sm:inline">Stadium Lobby</span>
          </Link>

          <span className="hidden md:block text-sm font-black uppercase tracking-[0.22em] text-[#FFCB05] whitespace-nowrap">
            Global League Ladder
          </span>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={fetchLeaderboard}
              aria-label="Refresh leaderboard"
              className="text-xs font-black uppercase px-3 py-2 rounded-lg bg-[#11182B] hover:bg-[#19233D] border border-white/10 text-slate-200 hover:text-[#FFCB05] cursor-pointer whitespace-nowrap"
            >
              ↻
            </button>
            <Link
              href="/deck-builder"
              className="text-xs font-black uppercase tracking-wider px-3.5 py-2 rounded-lg bg-[#E3350D] hover:bg-[#F0441C] text-white whitespace-nowrap"
            >
              Deck Forge
            </Link>
          </div>
        </div>
      </header>

      <div className="relative z-10 max-w-6xl mx-auto px-4 md:px-6 pt-6 sm:pt-8 space-y-6 sm:space-y-8">
        <section className="rounded-3xl bg-[#0B1222] border border-white/10 overflow-hidden shadow-2xl">
          <div className="h-1.5 w-full bg-gradient-to-r from-[#E3350D] via-[#FFCB05] to-[#2A75BB]" />
          <div className="p-5 sm:p-6 md:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
              <span className="text-[10px] font-black uppercase tracking-[0.24em] text-[#FFCB05]">
                Ranked ELO Standings
              </span>
              <h1 className="text-3xl md:text-5xl font-black uppercase tracking-tight mt-1">
                Champion Leaderboard
              </h1>
              <p className="text-sm text-slate-400 mt-2 max-w-xl">
                Win 1v1 and AI Gym Leader battles to climb from Poké Ball to Master Ball Tier.
              </p>
            </div>

            {viewer && (
              <div className="bg-[#070B14] border border-[#FFCB05]/45 rounded-2xl p-4 sm:min-w-[260px]">
                <span className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2">
                  Your Standing
                </span>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-2xl shrink-0">{viewer.avatar}</span>
                    <div className="min-w-0">
                      <div className="text-sm font-black text-white truncate">{viewer.displayName}</div>
                      <span
                        className={`inline-block text-[10px] font-black uppercase px-2 py-0.5 rounded border mt-0.5 ${TIER_UI[viewer.tier].pill}`}
                      >
                        {TIER_UI[viewer.tier].label}
                      </span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xl font-black text-[#FFCB05]">{viewer.elo}</div>
                    <div className="text-[10px] font-bold text-slate-400">
                      {viewer.rank ? `Rank #${viewer.rank}` : 'Unranked'}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTierFilter('ALL')}
            className={`px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-black uppercase border cursor-pointer whitespace-nowrap ${
              tierFilter === 'ALL'
                ? 'bg-[#FFCB05] text-[#070B14] border-[#FFCB05]'
                : 'bg-[#0B1222] text-slate-400 border-white/10 hover:text-white'
            }`}
          >
            All Tiers ({entries.length})
          </button>
          {(['MASTER_BALL', 'ULTRA_BALL', 'GREAT_BALL', 'POKE_BALL'] as RankTier[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTierFilter(t)}
              className={`px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-black uppercase border cursor-pointer whitespace-nowrap ${
                tierFilter === t
                  ? `${TIER_UI[t].pill} ring-2 ring-white/50`
                  : 'bg-[#0B1222] text-slate-400 border-white/10 hover:text-white'
              }`}
            >
              {TIER_UI[t].label} · {TIER_UI[t].min}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="h-72 rounded-3xl bg-[#0B1222] border border-white/10 animate-pulse" />
        ) : filtered.length === 0 ? (
          <div className="rounded-3xl bg-[#0B1222] border border-white/10 p-10 sm:p-12 text-center text-sm text-slate-400">
            No ranked trainers in this tier yet. Create a Trainer account and finish a match to claim #1!
          </div>
        ) : (
          <>
            {podium.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {podium.map((entry, idx) => (
                  <div
                    key={entry.username}
                    className={`rounded-2xl p-5 border flex flex-col justify-between gap-4 ${
                      idx === 0
                        ? 'bg-gradient-to-br from-[#2B2007] via-[#0F172A] to-[#090E1A] border-[#FFCB05] shadow-[0_14px_40px_rgba(255,203,5,0.2)]'
                        : 'bg-[#0B1222] border-white/15'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-lg font-black text-[#FFCB05]">
                        #{entry.rank} {idx === 0 ? '👑' : idx === 1 ? '🥈' : '🥉'}
                      </span>
                      <span
                        className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded border ${TIER_UI[entry.tier].pill}`}
                      >
                        {TIER_UI[entry.tier].label}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-xl bg-[#070B14] border border-white/15 flex items-center justify-center text-2xl shrink-0">
                        {entry.avatar}
                      </div>
                      <div className="min-w-0">
                        <div className="text-lg font-black text-white truncate">{entry.displayName}</div>
                        <div className="text-xs text-slate-400 truncate">@{entry.username}</div>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-3 border-t border-white/10 text-center text-xs">
                      <div>
                        <span className="block font-black text-[#FFCB05]">{entry.elo}</span>
                        <span className="text-[10px] text-slate-400 uppercase">ELO</span>
                      </div>
                      <div>
                        <span className="block font-black text-emerald-400">{entry.winRate}%</span>
                        <span className="text-[10px] text-slate-400 uppercase">Win Rate</span>
                      </div>
                      <div>
                        <span className="block font-black text-white">
                          {entry.wins}-{entry.losses}
                        </span>
                        <span className="text-[10px] text-slate-400 uppercase">W-L</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="rounded-3xl bg-[#0B1222] border border-white/10 overflow-hidden shadow-xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#070B14] border-b border-white/10 text-[10px] uppercase tracking-widest text-slate-400">
                    <tr>
                      <th className="py-3.5 px-4">Rank</th>
                      <th className="py-3.5 px-4">Trainer</th>
                      <th className="py-3.5 px-4">Tier</th>
                      <th className="py-3.5 px-4 text-right">ELO</th>
                      <th className="py-3.5 px-4 text-right">W / L</th>
                      <th className="py-3.5 px-4 text-right">Win %</th>
                      <th className="py-3.5 px-4 text-right">Streak</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {filtered.map((row) => {
                      const isMe = viewer?.username === row.username;
                      return (
                        <tr
                          key={row.username}
                          className={`transition-colors ${
                            isMe ? 'bg-[#FFCB05]/10' : 'hover:bg-white/[0.03]'
                          }`}
                        >
                          <td className="py-3.5 px-4 font-mono font-black text-[#FFCB05]">
                            #{row.rank}
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2.5">
                              <span className="text-lg">{row.avatar}</span>
                              <div>
                                <div className="font-black text-white">{row.displayName}</div>
                                <div className="text-[10px] text-slate-400">@{row.username}</div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`text-[10px] font-black uppercase px-2 py-0.5 rounded border whitespace-nowrap ${TIER_UI[row.tier].pill}`}
                            >
                              {TIER_UI[row.tier].label}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono font-black text-white">
                            {row.elo}
                          </td>
                          <td className="py-3.5 px-4 text-right font-bold whitespace-nowrap">
                            <span className="text-emerald-400">{row.wins}</span> /{' '}
                            <span className="text-rose-400">{row.losses}</span>
                          </td>
                          <td className="py-3.5 px-4 text-right font-black text-sky-300">
                            {row.winRate}%
                          </td>
                          <td className="py-3.5 px-4 text-right font-bold text-amber-300 whitespace-nowrap">
                            {row.winStreak > 0 ? `🔥 ${row.winStreak}` : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </main>
  );
}