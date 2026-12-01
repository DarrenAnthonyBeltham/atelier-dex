import { NextResponse } from 'next/server';
import {
  getRedisClient,
  getTopLeaderboardScores,
  getUserLeaderboardRank,
  updateLeaderboardScore,
} from '@/lib/redis';
import { getCurrentUser, getRankTier, getUserByUsername, toPublicProfile } from '@/lib/auth';
import { LeaderboardEntry } from '@/types/tcg';

export async function GET() {
  try {
    const viewer = await getCurrentUser().catch(() => null);
    let topScores = await getTopLeaderboardScores(50);

    if (topScores.length === 0) {
      const redis = await getRedisClient();
      const userKeys = await redis.keys('tcg-user:*');
      await Promise.all(
        userKeys.map(async (key) => {
          const username = key.replace(/^tcg-user:/, '');
          const u = await getUserByUsername(username);
          if (u) {
            await updateLeaderboardScore(
              u.username,
              typeof u.elo === 'number' ? u.elo : 1000
            );
          }
        })
      );
      topScores = await getTopLeaderboardScores(50);
    }

    if (viewer) {
      const existingRank = await getUserLeaderboardRank(viewer.username);
      if (existingRank === null) {
        await updateLeaderboardScore(
          viewer.username,
          typeof viewer.elo === 'number' ? viewer.elo : 1000
        );
        topScores = await getTopLeaderboardScores(50);
      }
    }

    const hydrated = await Promise.all(
      topScores.map(async (item) => {
        const user = await getUserByUsername(item.value);
        if (!user) return null;
        return { user, score: Math.round(item.score) };
      })
    );

    const entries: LeaderboardEntry[] = [];
    let rankCounter = 1;

    for (const row of hydrated) {
      if (!row) continue;
      const wins = row.user.wins || 0;
      const losses = row.user.losses || 0;
      const total = wins + losses;
      entries.push({
        rank: rankCounter++,
        username: row.user.username,
        displayName: row.user.displayName,
        avatar: row.user.avatar,
        elo: row.score,
        tier: getRankTier(row.score),
        wins,
        losses,
        winStreak: row.user.winStreak || 0,
        winRate: total > 0 ? Math.round((wins / total) * 100) : 0,
      });
    }

    const viewerRank = viewer ? await getUserLeaderboardRank(viewer.username) : null;

    return NextResponse.json({
      entries,
      viewer: viewer ? { ...toPublicProfile(viewer), rank: viewerRank } : null,
    });
  } catch (error) {
    console.error('GET /api/leaderboard error:', error);
    return NextResponse.json({ entries: [], viewer: null });
  }
}