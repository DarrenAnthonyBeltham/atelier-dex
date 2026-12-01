'use client';

import { useEffect, useRef, useState } from 'react';
import { CardInstance, ChatMessage, GameState, TcgCard } from '@/types/tcg';
import { GameCard } from './GameCard';
import { BattleVfxCanvas } from './BattleVfxCanvas';
import { BattleSplashOverlay } from './BattleSplashOverlay';
import { CoinFlipModal } from './CoinFlipModal';
import { RoomChat } from './RoomChat';
import { ELEMENT_MATRIX, getElementMatchup, resolveCardElement } from '@/lib/elements';
import { soundFx } from '@/lib/soundFx';

interface GameBoardProps {
  gameState: GameState;
  myPlayerId: 'player1' | 'player2' | null;
  isSpectator?: boolean;
  spectatorCount?: number;
  roomId: string;
  chatMessages: ChatMessage[];
  myDisplayName: string;
  myAvatar: string;
  onAction: (action: string, payload?: Record<string, unknown>) => Promise<void>;
  onInspectCard: (card: TcgCard) => void;
  isBusy: boolean;
}

interface TargetingTrainer {
  instanceId: string;
  effect: 'BOSS_ORDERS' | 'FREE_SWITCH';
  cardName: string;
}

const EmptySlot = ({ label }: { label: string }) => (
  <div className="w-28 h-40 md:w-36 md:h-52 rounded-xl border-2 border-dashed border-emerald-300/25 bg-[#041411]/60 flex items-center justify-center text-emerald-200/45 text-[11px] font-black uppercase tracking-widest text-center p-3">
    {label}
  </div>
);

const PrizeStack = ({ count, accent }: { count: number; accent: 'red' | 'blue' }) => (
  <div className="flex flex-col items-center gap-1.5 bg-[#070B14]/75 border border-white/10 rounded-xl px-2.5 py-2">
    <span className="text-[9px] font-black uppercase tracking-widest text-slate-400">Prizes</span>
    <div className="flex gap-1">
      {Array.from({ length: 3 }).map((_, idx) => {
        const remaining = idx < count;
        return (
          <div
            key={idx}
            className={`w-4 h-6 rounded-sm border transition-all ${
              remaining
                ? accent === 'red'
                  ? 'bg-gradient-to-b from-[#E3350D] to-[#7F1D1D] border-[#FFCB05]/80 shadow-[0_0_8px_rgba(255,203,5,0.4)]'
                  : 'bg-gradient-to-b from-[#2A75BB] to-[#1E3A8A] border-[#FFCB05]/80 shadow-[0_0_8px_rgba(56,189,248,0.4)]'
                : 'bg-slate-900/60 border-white/10 opacity-35'
            }`}
          />
        );
      })}
    </div>
    <span className="text-[10px] font-black text-[#FFCB05]">{count}/3</span>
  </div>
);

export const GameBoard = ({
  gameState,
  myPlayerId,
  isSpectator = false,
  spectatorCount = 0,
  roomId,
  chatMessages,
  myDisplayName,
  myAvatar,
  onAction,
  onInspectCard,
  isBusy,
}: GameBoardProps) => {
  const [energyMode, setEnergyMode] = useState(false);
  const [targetingTrainer, setTargetingTrainer] = useState<TargetingTrainer | null>(null);
  const [sidebarTab, setSidebarTab] = useState<'chat' | 'log'>('chat');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [lastReadChatCount, setLastReadChatCount] = useState(chatMessages.length);
  const [activeAnimId, setActiveAnimId] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [spectatorFlipped, setSpectatorFlipped] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(45);

  const lastPlayedSoundId = useRef<string | null>(null);
  const victoryPlayedRef = useRef(false);
  const timedOutTurnRef = useRef<number | null>(null);

  const viewBottomId: 'player1' | 'player2' = isSpectator
    ? spectatorFlipped
      ? 'player2'
      : 'player1'
    : myPlayerId || 'player1';

  const me = gameState.players.find((p) => p.id === viewBottomId);
  const opponent = gameState.players.find((p) => p.id !== viewBottomId);
  const playerCount = gameState.players.filter((p) => Boolean(p.occupiedBy)).length;
  const activeTurnPlayer = gameState.players.find((p) => p.id === gameState.activePlayerId);
  const hasBot = gameState.players.some((p) => Boolean(p.isBot));

  useEffect(() => {
    if (drawerOpen) {
      setLastReadChatCount(chatMessages.length);
    }
  }, [drawerOpen, chatMessages.length]);

  useEffect(() => {
    setEnergyMode(false);
    setTargetingTrainer(null);
  }, [gameState.turn, gameState.activePlayerId]);

  useEffect(() => {
    if (gameState.status !== 'PLAYING' || !gameState.turnDeadline) {
      setSecondsLeft(45);
      return;
    }

    const updateCountdown = () => {
      const remaining = Math.max(0, Math.ceil((gameState.turnDeadline! - Date.now()) / 1000));
      setSecondsLeft(remaining);

      if (
        remaining === 0 &&
        !isSpectator &&
        !activeTurnPlayer?.isBot &&
        timedOutTurnRef.current !== gameState.turn
      ) {
        timedOutTurnRef.current = gameState.turn;
        onAction('TIMEOUT_TURN');
      }
    };

    updateCountdown();
    const id = setInterval(updateCountdown, 500);
    return () => clearInterval(id);
  }, [
    gameState.status,
    gameState.turnDeadline,
    gameState.turn,
    isSpectator,
    activeTurnPlayer?.isBot,
    onAction,
  ]);

  useEffect(() => {
    const evt = gameState.lastEvent;
    if (!evt) return;

    setActiveAnimId(evt.id);

    if (!muted && evt.id !== lastPlayedSoundId.current) {
      lastPlayedSoundId.current = evt.id;
      if (evt.type === 'KO') soundFx.ko();
      else if (evt.type === 'ATTACK') soundFx.attack(Boolean(evt.isSuperEffective));
      else if (evt.type === 'DEFEND') soundFx.defend();
      else if (evt.type === 'HEAL') soundFx.heal();
      else if (evt.type === 'ENERGY') soundFx.energy();
      else if (evt.type === 'SUMMON') soundFx.summon();
      else soundFx.cardPlay();
    }

    const timer = setTimeout(() => setActiveAnimId(null), 1450);
    return () => clearTimeout(timer);
  }, [gameState.lastEvent?.id, muted]);

  useEffect(() => {
    if (
      gameState.status === 'FINISHED' &&
      !isSpectator &&
      gameState.winnerId === myPlayerId &&
      !victoryPlayedRef.current
    ) {
      victoryPlayedRef.current = true;
      if (!muted) soundFx.victory();
    } else if (gameState.status === 'PLAYING') {
      victoryPlayedRef.current = false;
    }
  }, [gameState.status, gameState.winnerId, myPlayerId, isSpectator, muted]);

  if (!me || !opponent) {
    return <div className="text-white text-center p-8">Waiting for players...</div>;
  }

  const isMyTurn =
    !isSpectator && gameState.activePlayerId === myPlayerId && gameState.status === 'PLAYING';
  const mustPromote = isMyTurn && !me.activePokemon && me.bench.some(Boolean);
  const isParalyzed = Boolean(me.activePokemon?.status === 'PARALYZED');
  const winnerPlayer = gameState.players.find((p) => p.id === gameState.winnerId);

  const rematchVotes = gameState.rematchVotes || [];
  const iVotedRematch = Boolean(myPlayerId && rematchVotes.includes(myPlayerId));
  const oppVotedRematch = Boolean(
    myPlayerId && rematchVotes.some((seat) => seat !== myPlayerId)
  );
  const unreadMobileCount = drawerOpen
    ? 0
    : Math.max(0, chatMessages.length - lastReadChatCount);

  const evt = activeAnimId && gameState.lastEvent?.id === activeAnimId ? gameState.lastEvent : null;
  const isAttackEvent = evt && (evt.type === 'ATTACK' || evt.type === 'KO');
  const isSummonEvent = evt && evt.type === 'SUMMON';

  const bottomActiveAnim = isAttackEvent
    ? evt.actorId === viewBottomId
      ? 'animate-lunge-up'
      : 'animate-hit-shake'
    : isSummonEvent && evt.actorId === viewBottomId
    ? 'animate-card-slam'
    : '';

  const topActiveAnim = isAttackEvent
    ? evt.actorId !== viewBottomId
      ? 'animate-lunge-down'
      : 'animate-hit-shake'
    : isSummonEvent && evt.actorId !== viewBottomId
    ? 'animate-card-slam'
    : '';

  const arenaShakeClass = isAttackEvent ? 'animate-arena-shake' : '';

  const myElement = me.activePokemon ? resolveCardElement(me.activePokemon.card) : null;
  const oppElement = opponent.activePokemon ? resolveCardElement(opponent.activePokemon.card) : null;
  const matchup =
    me.activePokemon && opponent.activePokemon
      ? getElementMatchup(me.activePokemon.card, opponent.activePokemon.card)
      : null;

  const handlePlayHandCard = async (card: CardInstance) => {
    if (!isMyTurn || isBusy) return;
    setEnergyMode(false);

    if (card.card.cardKind === 'TRAINER') {
      const eff = card.card.trainerEffect;
      if (eff === 'BOSS_ORDERS') {
        const oppBenchCount = opponent.bench.filter(Boolean).length;
        if (oppBenchCount > 0) {
          setTargetingTrainer({
            instanceId: card.instanceId,
            effect: 'BOSS_ORDERS',
            cardName: card.card.name,
          });
          return;
        }
      }
      if (eff === 'FREE_SWITCH') {
        const myBenchCount = me.bench.filter(Boolean).length;
        if (myBenchCount > 0) {
          setTargetingTrainer({
            instanceId: card.instanceId,
            effect: 'FREE_SWITCH',
            cardName: card.card.name,
          });
          return;
        }
      }
      if (!muted) soundFx.cardPlay();
      await onAction('PLAY_TO_BENCH', { instanceId: card.instanceId });
      return;
    }

    if (!muted) soundFx.summon();
    await onAction('PLAY_TO_BENCH', { instanceId: card.instanceId });
  };

  const handleOpponentBenchClick = async (instance: CardInstance) => {
    if (!isMyTurn || isBusy) return;
    if (targetingTrainer?.effect === 'BOSS_ORDERS') {
      const { instanceId } = targetingTrainer;
      setTargetingTrainer(null);
      if (!muted) soundFx.cardPlay();
      await onAction('PLAY_TO_BENCH', {
        instanceId,
        targetInstanceId: instance.instanceId,
      });
    }
  };

  const handleFieldCardClick = async (instance: CardInstance, isBench: boolean) => {
    if (!isMyTurn || isBusy) return;

    if (isBench && targetingTrainer?.effect === 'FREE_SWITCH') {
      const { instanceId } = targetingTrainer;
      setTargetingTrainer(null);
      if (!muted) soundFx.summon();
      await onAction('PLAY_TO_BENCH', {
        instanceId,
        targetInstanceId: instance.instanceId,
      });
      return;
    }

    if (energyMode && !gameState.energyAttachedThisTurn) {
      setEnergyMode(false);
      await onAction('ATTACH_ENERGY', { instanceId: instance.instanceId });
      return;
    }
    if (isBench) {
      if (!muted) soundFx.cardPlay();
      await onAction('PROMOTE_ACTIVE', { instanceId: instance.instanceId });
    }
  };

  const renderSidebarContent = () => (
    <>
      <div className="grid grid-cols-2 gap-1 bg-[#070B14] p-1 rounded-xl mb-3 text-xs font-black">
        <button
          onClick={() => setSidebarTab('chat')}
          className={`py-2 rounded-lg cursor-pointer ${
            sidebarTab === 'chat' ? 'bg-[#FFCB05] text-[#070B14]' : 'text-slate-400 hover:text-white'
          }`}
        >
          Chat ({chatMessages.length})
        </button>
        <button
          onClick={() => setSidebarTab('log')}
          className={`py-2 rounded-lg cursor-pointer ${
            sidebarTab === 'log' ? 'bg-[#FFCB05] text-[#070B14]' : 'text-slate-400 hover:text-white'
          }`}
        >
          Log
        </button>
      </div>

      <div className="flex-1 overflow-hidden">
        {sidebarTab === 'chat' ? (
          <RoomChat
            roomId={roomId}
            messages={chatMessages}
            senderName={myDisplayName}
            senderAvatar={myAvatar}
            seat={myPlayerId || 'spectator'}
          />
        ) : (
          <div className="h-full overflow-y-auto space-y-2 pr-1 text-xs">
            {[...gameState.log].reverse().map((entry, idx) => (
              <div
                key={idx}
                className="bg-[#0D1426] border border-white/10 rounded-lg p-2.5 text-slate-200 leading-relaxed"
              >
                {entry}
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );

  return (
    <div className="relative w-full max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4">
      <CoinFlipModal coinFlip={gameState.lastCoinFlip} />

      <div
        className={`lg:col-span-9 rounded-3xl bg-[#070B14] border border-white/15 shadow-[0_28px_80px_rgba(0,0,0,0.8)] overflow-hidden relative flex flex-col ${arenaShakeClass}`}
      >
        <div className="h-1.5 w-full bg-gradient-to-r from-[#E3350D] via-[#FFCB05] to-[#2A75BB] z-20" />

        <div className="bg-[#0B1222]/95 border-b border-white/10 px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 z-20">
          <div className="flex items-center gap-2 flex-wrap">
            {isSpectator && (
              <span className="px-2.5 py-1 rounded-lg bg-purple-500/20 border border-purple-400/50 text-purple-200 text-[11px] font-black uppercase tracking-wider">
                Live Spectate
              </span>
            )}
            <div
              className={`px-3 py-1 rounded-lg text-xs font-black uppercase tracking-wider flex items-center gap-2 ${
                gameState.status === 'FINISHED'
                  ? 'bg-[#FFCB05] text-[#070B14]'
                  : isMyTurn
                  ? 'bg-[#E3350D] text-white shadow-[0_0_18px_rgba(227,53,13,0.45)]'
                  : 'bg-[#111B33] text-slate-300 border border-white/10'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isMyTurn ? 'bg-[#FFCB05] animate-ping' : 'bg-emerald-400'
                }`}
              />
              {gameState.status === 'FINISHED'
                ? 'Match Complete'
                : isSpectator
                ? `${activeTurnPlayer?.name || 'Player'}'s Turn`
                : isMyTurn
                ? 'Your Turn'
                : activeTurnPlayer?.isBot
                ? `${opponent.name} Thinking...`
                : `${opponent.name}'s Turn`}
            </div>
            <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-[#070B14] border border-white/10 text-slate-300">
              T{String(gameState.turn).padStart(2, '0')}
            </span>
            {gameState.status === 'PLAYING' && !activeTurnPlayer?.isBot && (
              <span
                className={`text-xs font-mono font-black px-2.5 py-1 rounded-lg border ${
                  secondsLeft <= 10
                    ? 'bg-rose-600/25 border-rose-400 text-rose-300 animate-pulse'
                    : 'bg-[#070B14] border-white/10 text-[#FFCB05]'
                }`}
              >
                ⏱ {secondsLeft}s
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 text-[11px] font-bold flex-wrap">
            <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-emerald-300">
              {Math.max(playerCount, 1)}/2
            </span>
            {spectatorCount > 0 && (
              <span className="px-2.5 py-1 rounded-lg bg-purple-500/15 border border-purple-400/35 text-purple-200">
                {spectatorCount} 👁
              </span>
            )}
            {isSpectator && (
              <button
                type="button"
                onClick={() => setSpectatorFlipped((f) => !f)}
                className="px-2.5 py-1 rounded-lg bg-[#111B33] hover:bg-[#192647] border border-white/15 text-[#FFCB05] cursor-pointer"
              >
                Flip ⇅
              </button>
            )}
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden relative px-2.5 py-1 rounded-lg bg-[#111B33] hover:bg-[#192647] border border-[#FFCB05]/45 text-[#FFCB05] cursor-pointer"
            >
              💬 Chat
              {unreadMobileCount > 0 && (
                <span className="ml-1 px-1.5 py-0.2 rounded-full bg-[#E3350D] text-white text-[9px] font-black">
                  {unreadMobileCount}
                </span>
              )}
            </button>
            <button
              onClick={() => setMuted((m) => !m)}
              title={muted ? 'Unmute SFX' : 'Mute SFX'}
              className="px-2.5 py-1 rounded-lg bg-[#111B33] hover:bg-[#192647] border border-white/15 cursor-pointer"
            >
              {muted ? '🔇' : '🔊'}
            </button>
          </div>
        </div>

        <div className="relative flex-1 p-4 md:p-6 bg-[radial-gradient(ellipse_at_center,_#0B4A3E_0%,_#062B27_58%,_#041819_100%)] flex flex-col justify-between gap-4 overflow-hidden">
          <div className="pointer-events-none absolute inset-4 rounded-2xl border border-emerald-200/10" />
          <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-56 h-56 rounded-full border-2 border-emerald-200/[0.08]" />
          <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-16 h-16 rounded-full border-2 border-emerald-200/[0.12]" />

          <BattleVfxCanvas event={gameState.lastEvent} myPlayerId={viewBottomId} />
          <BattleSplashOverlay event={gameState.lastEvent} />

          {targetingTrainer && (
            <div className="relative z-20 bg-[#FFCB05]/20 border-2 border-[#FFCB05] text-[#FFCB05] rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-black">
              <span>
                {targetingTrainer.effect === 'BOSS_ORDERS'
                  ? `🎯 ${targetingTrainer.cardName}: Click an Opponent's Benched Pokémon to drag into Active!`
                  : `🔄 ${targetingTrainer.cardName}: Click one of YOUR Benched Pokémon to swap into Active!`}
              </span>
              <button
                type="button"
                onClick={() => setTargetingTrainer(null)}
                className="px-3 py-1 rounded-lg bg-[#070B14] text-white border border-white/20 text-[10px] uppercase cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}

          <div className="relative z-10 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 bg-[#070B14]/80 border border-white/10 px-3 py-1.5 rounded-xl">
                <span className="text-lg">{opponent.avatar}</span>
                <div className="leading-tight">
                  <span className="flex items-center gap-1.5 text-xs font-black text-white">
                    {opponent.name}
                    {opponent.isBot && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-purple-500/25 text-purple-200 uppercase">
                        AI
                      </span>
                    )}
                  </span>
                  <span className="block text-[10px] text-slate-400">
                    Hand: {opponent.hand.length} · Deck: {opponent.deck.length} · Discard: {opponent.discardPile.length}
                  </span>
                </div>
              </div>
              <PrizeStack count={opponent.prizeCards.length} accent="blue" />
            </div>

            <div className="flex justify-center flex-wrap gap-2">
              {opponent.bench.map((card, i) =>
                card ? (
                  <GameCard
                    key={card.instanceId}
                    instance={card}
                    size="sm"
                    isHighlighted={targetingTrainer?.effect === 'BOSS_ORDERS'}
                    animationClass={isSummonEvent && evt.actorId !== viewBottomId ? 'animate-card-slam' : ''}
                    onClick={
                      targetingTrainer?.effect === 'BOSS_ORDERS'
                        ? () => handleOpponentBenchClick(card)
                        : undefined
                    }
                    onInspect={() => onInspectCard(card.card)}
                  />
                ) : (
                  <div
                    key={i}
                    className="w-20 h-28 rounded-xl border border-dashed border-emerald-200/15 bg-[#041411]/45"
                  />
                )
              )}
            </div>

            <div className="relative flex flex-col items-center gap-1.5">
              {oppElement && (
                <span
                  className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-md border ${ELEMENT_MATRIX[oppElement].color}`}
                >
                  {ELEMENT_MATRIX[oppElement].icon} {oppElement}
                </span>
              )}
              {opponent.activePokemon ? (
                <GameCard
                  instance={opponent.activePokemon}
                  size="lg"
                  isGuarding={opponent.isGuarding}
                  animationClass={topActiveAnim}
                  onInspect={() => onInspectCard(opponent.activePokemon!.card)}
                />
              ) : (
                <EmptySlot label="Active Slot" />
              )}

              {evt && evt.targetId === opponent.id && evt.damage && (
                <div className="animate-damage-float pointer-events-none absolute top-6 left-1/2 z-40 whitespace-nowrap text-center">
                  <div className="text-4xl font-black text-rose-400 drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">
                    -{evt.damage}
                    {evt.isSuperEffective && (
                      <span className="block text-xs text-[#FFCB05] uppercase">Counter ×1.5!</span>
                    )}
                    {evt.wasBlocked && (
                      <span className="block text-xs text-sky-300 uppercase">Blocked -50%!</span>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="relative flex items-center justify-center my-1 z-10">
            <div className="w-full h-px bg-gradient-to-r from-transparent via-[#FFCB05]/50 to-transparent" />
            <div className="absolute px-3.5 py-1 rounded-full bg-[#070B14] border-2 border-[#FFCB05]/70 text-[#FFCB05] font-black text-[11px] tracking-[0.22em] shadow-[0_0_20px_rgba(255,203,5,0.3)]">
              VS
            </div>
          </div>

          {mustPromote && (
            <div className="bg-[#FFCB05]/20 border border-[#FFCB05] text-[#FFCB05] text-center text-xs font-black uppercase tracking-wider py-2.5 rounded-xl animate-pulse z-10">
              Active Pokémon Knocked Out — Click a Benched Pokémon to Promote
            </div>
          )}

          <div className="relative z-10 flex flex-col gap-4">
            <div className="flex flex-col md:flex-row items-center justify-center gap-5">
              <div className="relative flex flex-col items-center gap-1.5">
                {me.activePokemon ? (
                  <GameCard
                    instance={me.activePokemon}
                    size="lg"
                    isGuarding={me.isGuarding}
                    isHighlighted={energyMode}
                    animationClass={bottomActiveAnim}
                    onClick={!isSpectator ? () => handleFieldCardClick(me.activePokemon!, false) : undefined}
                    onInspect={() => onInspectCard(me.activePokemon!.card)}
                  />
                ) : (
                  <EmptySlot label={isSpectator ? 'Active Slot' : 'Deploy Active'} />
                )}
                {myElement && (
                  <span
                    className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-md border ${ELEMENT_MATRIX[myElement].color}`}
                  >
                    {ELEMENT_MATRIX[myElement].icon} {myElement}
                  </span>
                )}

                {evt && evt.targetId === me.id && evt.damage && (
                  <div className="animate-damage-float pointer-events-none absolute top-4 left-1/2 z-40 whitespace-nowrap text-center">
                    <div className="text-4xl font-black text-rose-400 drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">
                      -{evt.damage}
                      {evt.isSuperEffective && (
                        <span className="block text-xs text-[#FFCB05] uppercase">Countered ×1.5!</span>
                      )}
                      {evt.wasBlocked && (
                        <span className="block text-xs text-sky-300 uppercase">Blocked -50%!</span>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {isMyTurn && (
                <div className="bg-[#070B14]/92 backdrop-blur-md border border-white/15 rounded-2xl p-3.5 w-full max-w-[270px] flex flex-col gap-2 shadow-2xl">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase tracking-[0.2em] text-[#FFCB05] font-black">
                      Command Deck
                    </span>
                    <span className="text-[10px] text-slate-400 font-bold">
                      {gameState.energyAttachedThisTurn ? 'Energy Used' : '1 Energy Ready'}
                    </span>
                  </div>

                  {matchup && (
                    <div className="flex items-center justify-between text-[11px] bg-[#0D1426] border border-white/10 rounded-lg px-2.5 py-1.5">
                      <span className="text-slate-200 font-bold">
                        {ELEMENT_MATRIX[matchup.attackerElement].icon} {matchup.attackerElement} →{' '}
                        {ELEMENT_MATRIX[matchup.defenderElement].icon} {matchup.defenderElement}
                      </span>
                      <span
                        className={`font-black ${
                          matchup.status === 'COUNTER'
                            ? 'text-emerald-400'
                            : matchup.status === 'RESIST'
                            ? 'text-rose-400'
                            : 'text-slate-400'
                        }`}
                      >
                        {matchup.status === 'COUNTER'
                          ? '×1.5'
                          : matchup.status === 'RESIST'
                          ? '×0.75'
                          : '×1.0'}
                      </span>
                    </div>
                  )}

                  <button
                    disabled={gameState.energyAttachedThisTurn || isBusy}
                    onClick={() => {
                      setTargetingTrainer(null);
                      setEnergyMode((prev) => !prev);
                    }}
                    className={`w-full py-2.5 px-3 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center justify-between cursor-pointer ${
                      energyMode
                        ? 'bg-[#FFCB05] text-[#070B14] ring-2 ring-white'
                        : gameState.energyAttachedThisTurn
                        ? 'bg-slate-800/70 text-slate-500 cursor-not-allowed'
                        : 'bg-[#FFCB05]/15 text-[#FFCB05] border border-[#FFCB05]/45 hover:bg-[#FFCB05]/25'
                    }`}
                  >
                    <span>{energyMode ? 'Select Pokémon...' : '⚡ Attach Energy'}</span>
                    <span>{gameState.energyAttachedThisTurn ? '0' : '+1'}</span>
                  </button>

                  {isParalyzed && (
                    <div className="bg-amber-400/20 border border-amber-400/60 text-amber-200 text-[11px] font-bold px-2.5 py-1.5 rounded-lg text-center">
                      ⚡ Paralyzed — Cannot attack this turn. Switch, Guard, or Pass.
                    </div>
                  )}

                  {me.activePokemon && opponent.activePokemon ? (
                    <div className="flex flex-col gap-1.5">
                      {(me.activePokemon.card.attacks || []).map((atk, idx) => {
                        const cost = atk.convertedEnergyCost ?? atk.cost?.length ?? 1;
                        const canAfford = me.activePokemon!.energy >= cost && !isParalyzed;
                        const baseDmg = parseInt(atk.damage?.replace(/\D/g, '') || '', 10);
                        const previewDmg = matchup
                          ? Math.max(
                              10,
                              Math.round((Number.isNaN(baseDmg) ? 20 : baseDmg) * matchup.multiplier)
                            )
                          : Number.isNaN(baseDmg)
                          ? 20
                          : baseDmg;

                        return (
                          <button
                            key={atk.name}
                            disabled={!canAfford || isBusy}
                            onClick={() => onAction('ATTACK', { attackIndex: idx })}
                            className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-black transition-all flex items-center justify-between ${
                              canAfford
                                ? 'bg-[#E3350D] hover:bg-[#F0441C] text-white border-b-2 border-[#991B1B] shadow-md cursor-pointer'
                                : 'bg-slate-800/70 text-slate-500 cursor-not-allowed'
                            }`}
                          >
                            <span className="truncate">
                              {atk.name} ({cost}⚡)
                            </span>
                            <span className="ml-2 text-[#FFCB05]">{previewDmg}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-400 italic text-center py-1">
                      Both sides need an Active Pokémon to clash.
                    </p>
                  )}

                  <div className="grid grid-cols-2 gap-1.5 pt-1">
                    <button
                      disabled={!me.activePokemon || isBusy}
                      onClick={() => onAction('DEFEND')}
                      className="py-2 rounded-xl bg-[#2A75BB] hover:bg-[#3585D1] text-white text-xs font-black uppercase tracking-wider border-b-2 border-[#1B4D7E] cursor-pointer disabled:opacity-40"
                    >
                      Guard
                    </button>
                    <button
                      disabled={isBusy}
                      onClick={() => onAction('END_TURN')}
                      className="py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-black uppercase tracking-wider border border-white/10 cursor-pointer"
                    >
                      Pass →
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-center flex-wrap gap-2">
              {me.bench.map((card, i) =>
                card ? (
                  <GameCard
                    key={card.instanceId}
                    instance={card}
                    size="sm"
                    isHighlighted={
                      energyMode || mustPromote || targetingTrainer?.effect === 'FREE_SWITCH'
                    }
                    animationClass={isSummonEvent && evt.actorId === viewBottomId ? 'animate-card-slam' : ''}
                    onClick={!isSpectator ? () => handleFieldCardClick(card, true) : undefined}
                    onInspect={() => onInspectCard(card.card)}
                  />
                ) : (
                  <div
                    key={i}
                    className="w-20 h-28 rounded-xl border border-dashed border-emerald-200/20 bg-[#041411]/45 flex items-center justify-center text-[10px] font-bold uppercase text-emerald-200/35"
                  >
                    Bench
                  </div>
                )
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2.5 bg-[#070B14]/80 border border-white/10 px-3 py-1.5 rounded-xl">
                <span className="text-lg">{me.avatar}</span>
                <div className="leading-tight">
                  <span className="block text-xs font-black text-white">{me.name}</span>
                  <span className="block text-[10px] text-slate-400">
                    Hand: {me.hand.length} · Deck: {me.deck.length} · Discard: {me.discardPile.length}
                  </span>
                </div>
              </div>
              <PrizeStack count={me.prizeCards.length} accent="red" />
            </div>
          </div>

          <div className="bg-[#070B14]/85 rounded-2xl p-3 border border-white/10 z-10">
            {isSpectator ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-[11px] font-black uppercase tracking-widest text-purple-300">
                  Spectator Broadcast · Hands Redacted Server-Side ({me.name}: {me.hand.length} cards)
                </span>
                <div className="flex gap-1.5 overflow-x-auto py-1">
                  {me.hand.map((card) => (
                    <div key={card.instanceId} className="shrink-0">
                      <GameCard isFaceDown size="sm" />
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <>
                <div className="flex justify-between items-center mb-2">
                  <span className="text-[11px] font-black uppercase tracking-widest text-[#FFCB05]">
                    Hand ({me.hand.length}) ·{' '}
                    {isMyTurn ? 'Click to Deploy or Activate · Hover Info to Inspect' : 'Opponent Turn'}
                  </span>
                </div>
                <div className="flex gap-2.5 overflow-x-auto pb-2 pt-2 px-1">
                  {me.hand.map((card) => (
                    <div key={card.instanceId} className="shrink-0">
                      <GameCard
                        instance={card}
                        size="md"
                        isHighlighted={
                          (isMyTurn && !me.activePokemon && card.card.cardKind !== 'TRAINER') ||
                          targetingTrainer?.instanceId === card.instanceId
                        }
                        onClick={isMyTurn && !isBusy ? () => handlePlayHandCard(card) : undefined}
                        onInspect={() => onInspectCard(card.card)}
                      />
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          {gameState.status === 'FINISHED' && (
            <div className="absolute inset-0 bg-[#070B14]/92 backdrop-blur-md flex flex-col items-center justify-center z-40 p-6 text-center">
              <p className="text-[#FFCB05] font-black tracking-[0.28em] uppercase text-xs mb-2">
                Stadium Match Complete
              </p>
              <h2 className="text-4xl md:text-5xl font-black uppercase text-white mb-3">
                {isSpectator
                  ? `🏆 ${winnerPlayer?.name || 'Challenger'} Wins`
                  : gameState.winnerId === myPlayerId
                  ? '🏆 Victory'
                  : 'Defeat'}
              </h2>
              {!isSpectator && !hasBot && (
                <p className="text-xs text-slate-300 mb-6">
                  {iVotedRematch
                    ? 'Rematch requested — waiting for opponent confirmation (1/2)...'
                    : oppVotedRematch
                    ? `${opponent.name} wants a Rematch! Accept to start immediately.`
                    : 'Both players must confirm for a rematch.'}
                </p>
              )}
              {!isSpectator && (
                <button
                  disabled={iVotedRematch || isBusy}
                  onClick={() => onAction('VOTE_REMATCH')}
                  className="bg-[#FFCB05] hover:bg-[#FFD633] text-[#070B14] font-black uppercase tracking-wider px-8 py-3.5 rounded-xl border-b-4 border-[#B48A00] text-sm shadow-xl cursor-pointer disabled:opacity-50"
                >
                  {hasBot
                    ? 'Play Rematch vs AI'
                    : iVotedRematch
                    ? 'Waiting for Opponent (1/2)...'
                    : oppVotedRematch
                    ? 'Accept Rematch (2/2)'
                    : 'Request Rematch'}
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <aside className="hidden lg:flex lg:col-span-3 bg-[#0B1222] border border-white/10 rounded-3xl p-4 flex-col h-[78vh]">
        {renderSidebarContent()}
      </aside>

      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex justify-end lg:hidden"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            className="w-full max-w-sm bg-[#0B1222] border-l border-white/15 h-full p-4 flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-black uppercase tracking-widest text-[#FFCB05]">
                Stadium Feed
              </span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="text-slate-400 hover:text-white text-xl font-black cursor-pointer"
              >
                &times;
              </button>
            </div>
            {renderSidebarContent()}
          </div>
        </div>
      )}
    </div>
  );
};