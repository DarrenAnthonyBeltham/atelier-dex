import { BotDifficulty, CardInstance, GameState, PlayerState } from '@/types/tcg';
import { getElementMatchup } from '@/lib/elements';

export interface BotProfile {
  difficulty: BotDifficulty;
  name: string;
  avatar: string;
  deckId: string;
  tagline: string;
}

export const BOT_PROFILES: Record<BotDifficulty, BotProfile> = {
  ROOKIE: {
    difficulty: 'ROOKIE',
    name: 'Youngster Joey AI',
    avatar: '🧢',
    deckId: 'kanto-starters',
    tagline: 'Casual pacing · Learns the ropes',
  },
  GYM_LEADER: {
    difficulty: 'GYM_LEADER',
    name: 'Gym Leader Lance AI',
    avatar: '🐉',
    deckId: 'skybound-gale',
    tagline: 'Tactical swaps · Uses Trainer items & type counters',
  },
  CHAMPION: {
    difficulty: 'CHAMPION',
    name: 'Champion Cynthia AI',
    avatar: '👑',
    deckId: 'legendary-clash',
    tagline: 'Optimal counters, energy denial & lethal calculations',
  },
};

export interface BotDecision {
  action: string;
  payload?: Record<string, unknown>;
}

function getBestAttack(
  attacker: CardInstance,
  defender: CardInstance | null
): { index: number; damage: number; cost: number } | null {
  const attacks = attacker.card.attacks || [];
  let best: { index: number; damage: number; cost: number } | null = null;

  const mult = defender ? getElementMatchup(attacker.card, defender.card).multiplier : 1;

  attacks.forEach((atk, index) => {
    const cost = atk.convertedEnergyCost ?? atk.cost?.length ?? 1;
    if (attacker.energy < cost) return;
    const base = parseInt(atk.damage?.replace(/\D/g, '') || '', 10);
    const est = Math.max(10, Math.round((Number.isNaN(base) ? 20 : base) * mult));
    if (!best || est > best.damage) {
      best = { index, damage: est, cost };
    }
  });

  return best;
}

function pickBestPokemon(candidates: CardInstance[], opponentActive: CardInstance | null): CardInstance {
  return [...candidates].sort((a, b) => {
    const multA = opponentActive ? getElementMatchup(a.card, opponentActive.card).multiplier : 1;
    const multB = opponentActive ? getElementMatchup(b.card, opponentActive.card).multiplier : 1;
    const scoreA = multA * 100 + a.currentHp + a.energy * 25;
    const scoreB = multB * 100 + b.currentHp + b.energy * 25;
    return scoreB - scoreA;
  })[0];
}

function pickBestTrainer(
  bot: PlayerState,
  opponent: PlayerState,
  difficulty: BotDifficulty
): { instanceId: string; targetInstanceId?: string } | null {
  const trainers = bot.hand.filter((c) => c.card.cardKind === 'TRAINER');
  if (trainers.length === 0) return null;

  if (difficulty === 'ROOKIE' && Math.random() < 0.45) return null;

  for (const t of trainers) {
    const eff = t.card.trainerEffect;

    if (eff === 'DRAW_2' && bot.deck.length >= 2) {
      return { instanceId: t.instanceId };
    }
    if (eff === 'ENERGY_TURBO' && bot.activePokemon) {
      return { instanceId: t.instanceId };
    }
    if (
      eff === 'HEAL_40' &&
      bot.activePokemon &&
      bot.activePokemon.maxHp - bot.activePokemon.currentHp >= 30
    ) {
      return { instanceId: t.instanceId };
    }
    if (eff === 'PIERCE_30' && opponent.activePokemon) {
      return { instanceId: t.instanceId };
    }
    if (
      eff === 'CRUSHING_HAMMER' &&
      opponent.activePokemon &&
      opponent.activePokemon.energy > 0 &&
      difficulty !== 'ROOKIE'
    ) {
      return { instanceId: t.instanceId };
    }
    if (eff === 'AEGIS_CHARM' && bot.activePokemon && !bot.isGuarding) {
      return { instanceId: t.instanceId };
    }
    if (eff === 'BOSS_ORDERS' && difficulty === 'CHAMPION') {
      const oppBench = opponent.bench.filter((b): b is CardInstance => Boolean(b));
      if (oppBench.length > 0 && opponent.activePokemon) {
        const weakest = [...oppBench].sort((a, b) => a.currentHp - b.currentHp)[0];
        if (weakest.currentHp < opponent.activePokemon.currentHp) {
          return { instanceId: t.instanceId, targetInstanceId: weakest.instanceId };
        }
      }
    }
    if (eff === 'FREE_SWITCH' && bot.activePokemon && difficulty !== 'ROOKIE') {
      const myBench = bot.bench.filter((b): b is CardInstance => Boolean(b));
      if (myBench.length > 0 && bot.activePokemon.currentHp <= bot.activePokemon.maxHp * 0.35) {
        const healthiest = pickBestPokemon(myBench, opponent.activePokemon);
        if (healthiest.currentHp > bot.activePokemon.currentHp) {
          return { instanceId: t.instanceId, targetInstanceId: healthiest.instanceId };
        }
      }
    }
  }

  return null;
}

export function decideBotAction(gameState: GameState): BotDecision {
  const bot = gameState.players.find((p) => p.id === gameState.activePlayerId);
  const opponent = gameState.players.find((p) => p.id !== gameState.activePlayerId);
  if (!bot || !opponent) return { action: 'END_TURN' };

  const difficulty: BotDifficulty = bot.botDifficulty || 'GYM_LEADER';
  const handMons = bot.hand.filter((c) => c.card.cardKind !== 'TRAINER');
  const benchMons = bot.bench.filter((b): b is CardInstance => Boolean(b));
  const emptyBenchSlots = bot.bench.filter((b) => b === null).length;

  if (!bot.activePokemon) {
    if (benchMons.length > 0) {
      const chosen =
        difficulty === 'ROOKIE'
          ? benchMons[0]
          : pickBestPokemon(benchMons, opponent.activePokemon);
      return { action: 'PROMOTE_ACTIVE', payload: { instanceId: chosen.instanceId } };
    }
    if (handMons.length > 0) {
      const chosen =
        difficulty === 'ROOKIE'
          ? handMons[0]
          : pickBestPokemon(handMons, opponent.activePokemon);
      return { action: 'PLAY_TO_BENCH', payload: { instanceId: chosen.instanceId } };
    }
    return { action: 'END_TURN' };
  }

  const maxBenchDesired = difficulty === 'ROOKIE' ? 2 : 3;
  if (benchMons.length < maxBenchDesired && emptyBenchSlots > 0 && handMons.length > 0) {
    const chosen =
      difficulty === 'ROOKIE'
        ? handMons[0]
        : pickBestPokemon(handMons, opponent.activePokemon);
    return { action: 'PLAY_TO_BENCH', payload: { instanceId: chosen.instanceId } };
  }

  const trainerMove = pickBestTrainer(bot, opponent, difficulty);
  if (trainerMove) {
    return {
      action: 'PLAY_TO_BENCH',
      payload: {
        instanceId: trainerMove.instanceId,
        targetInstanceId: trainerMove.targetInstanceId,
      },
    };
  }

  if (!gameState.energyAttachedThisTurn) {
    const activeNeedsEnergy =
      (bot.activePokemon.card.attacks || []).some(
        (a) => (a.convertedEnergyCost ?? a.cost?.length ?? 1) > bot.activePokemon!.energy
      ) || bot.activePokemon.energy < 2;

    if (activeNeedsEnergy || benchMons.length === 0) {
      return {
        action: 'ATTACH_ENERGY',
        payload: { instanceId: bot.activePokemon.instanceId },
      };
    }

    const bestBench = pickBestPokemon(benchMons, opponent.activePokemon);
    return { action: 'ATTACH_ENERGY', payload: { instanceId: bestBench.instanceId } };
  }

  if (bot.activePokemon.status !== 'PARALYZED' && opponent.activePokemon) {
    const bestAtk = getBestAttack(bot.activePokemon, opponent.activePokemon);
    if (bestAtk) {
      const hpRatio = bot.activePokemon.currentHp / bot.activePokemon.maxHp;
      const shouldGuardInstead =
        difficulty === 'CHAMPION' &&
        !bot.isGuarding &&
        hpRatio < 0.35 &&
        bestAtk.damage < opponent.activePokemon.currentHp &&
        Math.random() < 0.4;

      if (shouldGuardInstead) {
        return { action: 'DEFEND' };
      }
      return { action: 'ATTACK', payload: { attackIndex: bestAtk.index } };
    }
  }

  if (!bot.isGuarding && (difficulty !== 'ROOKIE' || Math.random() < 0.5)) {
    return { action: 'DEFEND' };
  }

  return { action: 'END_TURN' };
}