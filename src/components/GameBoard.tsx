'use client';

import { useEffect, useRef, useState } from 'react';
import { CardInstance, ChatMessage, GameState, TcgCard } from '@/types/tcg';
import { GameCard } from './GameCard';
import { BattleVfxCanvas } from './BattleVfxCanvas';
import { BattleSplashOverlay } from './BattleSplashOverlay';
import { RoomChat } from './RoomChat';
import { ELEMENT_MATRIX, getElementMatchup, resolveCardElement } from '@/lib/elements';
import { soundFx } from '@/lib/soundFx';

interface GameBoardProps {
  gameState: GameState;
  myPlayerId: 'player1' | 'player2';
  roomId: string;
  chatMessages: ChatMessage[];
  myDisplayName: string;
  myAvatar: string;
  onAction: (action: string, payload?: Record<string, unknown>) => Promise<void>;
  onInspectCard: (card: TcgCard) => void;
  isBusy: boolean;
}

const EmptySlot = ({ label }: { label: string }) => (
  <div className="w-28 h-40 md:w-36 md:h-52 rounded-xl border-2 border-dashed border-emerald-300/30 bg-slate-950/30 flex items-center justify-center text-emerald-200/40 text-xs font-semibold uppercase tracking-wider text-center p-2">
    {label}
  </div>
);

export const GameBoard = ({
  gameState,
  myPlayerId,
  roomId,
  chatMessages,
  myDisplayName,
  myAvatar,
  onAction,
  onInspectCard,
  isBusy,
}: GameBoardProps) => {
  const [energyMode, setEnergyMode] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<'chat' | 'log'>('chat');
  const [activeAnimId, setActiveAnimId] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);

  const lastPlayedSoundId = useRef<string | null>(null);
  const victoryPlayedRef = useRef(false);

  const me = gameState.players.find((p) => p.id === myPlayerId);
  const opponent = gameState.players.find((p) => p.id !== myPlayerId);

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
      else soundFx.cardPlay();
    }

    const timer = setTimeout(() => setActiveAnimId(null), 1450);
    return () => clearTimeout(timer);
  }, [gameState.lastEvent?.id, muted]);

  useEffect(() => {
    if (gameState.status === 'FINISHED' && gameState.winnerId === myPlayerId && !victoryPlayedRef.current) {
      victoryPlayedRef.current = true;
      if (!muted) soundFx.victory();
    } else if (gameState.status === 'PLAYING') {
      victoryPlayedRef.current = false;
    }
  }, [gameState.status, gameState.winnerId, myPlayerId, muted]);

  if (!me || !opponent) {
    return <div className="text-white text-center p-8">Waiting for players...</div>;
  }

  const isMyTurn = gameState.activePlayerId === myPlayerId && gameState.status === 'PLAYING';
  const mustPromote = isMyTurn && !me.activePokemon && me.bench.some(Boolean);

  const evt = activeAnimId && gameState.lastEvent?.id === activeAnimId ? gameState.lastEvent : null;
  const isAttackEvent = evt && (evt.type === 'ATTACK' || evt.type === 'KO');
  const isSummonEvent = evt && evt.type === 'SUMMON';

  const myActiveAnim = isAttackEvent
    ? evt.actorId === myPlayerId
      ? 'animate-lunge-up'
      : 'animate-hit-shake'
    : isSummonEvent && evt.actorId === myPlayerId
    ? 'animate-card-slam'
    : '';

  const oppActiveAnim = isAttackEvent
    ? evt.actorId !== myPlayerId
      ? 'animate-lunge-down'
      : 'animate-hit-shake'
    : isSummonEvent && evt.actorId !== myPlayerId
    ? 'animate-card-slam'
    : '';

  const arenaShakeClass = isAttackEvent ? 'animate-arena-shake' : '';

  const myElement = me.activePokemon ? resolveCardElement(me.activePokemon.card) : null;
  const oppElement = opponent.activePokemon ? resolveCardElement(opponent.activePokemon.card) : null;
  const matchup =
    me.activePokemon && opponent.activePokemon
      ? getElementMatchup(me.activePokemon.card, opponent.activePokemon.card)
      : null;

  const handleFieldCardClick = async (instance: CardInstance, isBench: boolean) => {
    if (!isMyTurn || isBusy) return;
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

  return (
    <div className="relative w-full max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div
        className={`lg:col-span-9 rounded-2xl bg-[radial-gradient(ellipse_at_center,_#065f46_0%,_#064e3b_55%,_#022c22_100%)] border-4 border-amber-400/60 shadow-2xl p-4 md:p-6 flex flex-col justify-between gap-4 relative overflow-hidden ${arenaShakeClass}`}
      >
        <BattleVfxCanvas event={gameState.lastEvent} myPlayerId={myPlayerId} />
        <BattleSplashOverlay event={gameState.lastEvent} />

        <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950/75 backdrop-blur-md px-4 py-2.5 rounded-xl border border-white/10 z-10">
          <div className="flex items-center gap-3">
            <span
              className={`w-3 h-3 rounded-full ${
                isMyTurn ? 'bg-amber-400 animate-pulse' : 'bg-slate-500'
              }`}
            />
            <span className="font-bold text-white tracking-wide text-sm md:text-base">
              {gameState.status === 'FINISHED'
                ? 'Match Finished'
                : isMyTurn
                ? `${me.avatar} YOUR TURN`
                : `${opponent.avatar} ${opponent.name}'s Turn...`}
            </span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-white/10 text-emerald-200">
              Turn {gameState.turn}
            </span>
          </div>

          <div className="flex items-center gap-3 text-xs font-semibold text-slate-200">
            <span>
              {opponent.avatar} {opponent.name}: 🏆 {opponent.prizeCards.length}
            </span>
            <span>
              {me.avatar} {me.name}: 🏆 {me.prizeCards.length}
            </span>
            <span>🃏 {me.deck.length}</span>
            <button
              onClick={() => setMuted((m) => !m)}
              title={muted ? 'Unmute SFX' : 'Mute SFX'}
              className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 cursor-pointer"
            >
              {muted ? '🔇' : '🔊'}
            </button>
          </div>
        </div>

        <div className="flex flex-col items-center gap-3 z-10">
          <div className="flex justify-center flex-wrap gap-2">
            {opponent.bench.map((card, i) =>
              card ? (
                <GameCard
                  key={card.instanceId}
                  instance={card}
                  size="sm"
                  animationClass={isSummonEvent && evt.actorId !== myPlayerId ? 'animate-card-slam' : ''}
                  onInspect={() => onInspectCard(card.card)}
                />
              ) : (
                <div
                  key={i}
                  className="w-20 h-28 rounded-xl border border-dashed border-white/15 bg-black/20"
                />
              )
            )}
          </div>

          <div className="relative flex flex-col items-center gap-1.5">
            {oppElement && (
              <span
                className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full border ${ELEMENT_MATRIX[oppElement].color}`}
              >
                {ELEMENT_MATRIX[oppElement].icon} {oppElement}
              </span>
            )}
            {opponent.activePokemon ? (
              <GameCard
                instance={opponent.activePokemon}
                size="lg"
                isGuarding={opponent.isGuarding}
                animationClass={oppActiveAnim}
                onInspect={() => onInspectCard(opponent.activePokemon!.card)}
              />
            ) : (
              <EmptySlot label="Opponent Active" />
            )}

            {evt && evt.targetId === opponent.id && evt.damage && (
              <div className="animate-damage-float pointer-events-none absolute top-6 left-1/2 z-40 whitespace-nowrap text-center">
                <div className="text-4xl font-black text-rose-400 drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">
                  -{evt.damage}
                  {evt.isSuperEffective && (
                    <span className="block text-xs text-amber-300 uppercase">Counter ×1.5!</span>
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
          <div className="w-full h-px bg-gradient-to-r from-transparent via-amber-400/70 to-transparent" />
          <span className="absolute bg-slate-950 text-amber-400 font-black text-xs px-3 py-1 rounded-full border border-amber-400/60 tracking-widest">
            VS
          </span>
        </div>

        {mustPromote && (
          <div className="bg-amber-500/20 border border-amber-400 text-amber-200 text-center text-sm font-bold py-2 rounded-lg animate-pulse z-10">
            Your Active Pokémon fainted! Click a Benched Pokémon to send it out.
          </div>
        )}

        <div className="flex flex-col items-center gap-4 z-10">
          <div className="flex flex-col md:flex-row items-center gap-4">
            <div className="relative flex flex-col items-center gap-1.5">
              {me.activePokemon ? (
                <GameCard
                  instance={me.activePokemon}
                  size="lg"
                  isGuarding={me.isGuarding}
                  isHighlighted={energyMode}
                  animationClass={myActiveAnim}
                  onClick={() => handleFieldCardClick(me.activePokemon!, false)}
                  onInspect={() => onInspectCard(me.activePokemon!.card)}
                />
              ) : (
                <EmptySlot label="Play Active from Hand" />
              )}
              {myElement && (
                <span
                  className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full border ${ELEMENT_MATRIX[myElement].color}`}
                >
                  {ELEMENT_MATRIX[myElement].icon} {myElement}
                </span>
              )}

              {evt && evt.targetId === me.id && evt.damage && (
                <div className="animate-damage-float pointer-events-none absolute top-4 left-1/2 z-40 whitespace-nowrap text-center">
                  <div className="text-4xl font-black text-rose-400 drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">
                    -{evt.damage}
                    {evt.isSuperEffective && (
                      <span className="block text-xs text-amber-300 uppercase">Countered ×1.5!</span>
                    )}
                    {evt.wasBlocked && (
                      <span className="block text-xs text-sky-300 uppercase">Blocked -50%!</span>
                    )}
                  </div>
                </div>
              )}
            </div>

            {isMyTurn && (
              <div className="bg-slate-950/85 backdrop-blur-md border border-white/15 rounded-xl p-3 w-64 flex flex-col gap-2">
                <p className="text-[11px] uppercase tracking-wider text-slate-400 font-bold">
                  Battle Actions
                </p>

                {matchup && (
                  <div className="flex items-center justify-between text-[11px] bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5">
                    <span className="text-slate-200 font-semibold">
                      {ELEMENT_MATRIX[matchup.attackerElement].icon} {matchup.attackerElement} vs{' '}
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
                        ? '▲ 1.5×'
                        : matchup.status === 'RESIST'
                        ? '▼ 0.75×'
                        : '1.0×'}
                    </span>
                  </div>
                )}

                <button
                  disabled={gameState.energyAttachedThisTurn || isBusy}
                  onClick={() => setEnergyMode((prev) => !prev)}
                  className={`w-full py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-between cursor-pointer ${
                    energyMode
                      ? 'bg-amber-400 text-slate-950 ring-2 ring-white'
                      : gameState.energyAttachedThisTurn
                      ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                      : 'bg-amber-500/20 text-amber-300 border border-amber-400/40 hover:bg-amber-500/30'
                  }`}
                >
                  <span>⚡ {energyMode ? 'Click a Pokémon...' : 'Attach Energy'}</span>
                  <span>{gameState.energyAttachedThisTurn ? 'Used' : '1/Turn'}</span>
                </button>

                {me.activePokemon && opponent.activePokemon ? (
                  <div className="flex flex-col gap-1.5">
                    {(me.activePokemon.card.attacks || []).map((atk, idx) => {
                      const cost = atk.convertedEnergyCost ?? atk.cost?.length ?? 1;
                      const canAfford = me.activePokemon!.energy >= cost;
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
                          className={`w-full text-left px-3 py-2 rounded-lg text-xs font-bold transition-all flex items-center justify-between ${
                            canAfford
                              ? 'bg-gradient-to-r from-rose-600 to-orange-500 text-white hover:brightness-110 shadow-md cursor-pointer'
                              : 'bg-slate-800/80 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          <span className="truncate">
                            ⚔️ {atk.name} ({cost}⚡)
                          </span>
                          <span className="ml-2 text-amber-200">{previewDmg}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 italic">
                    Both players need an Active Pokémon to attack.
                  </p>
                )}

                <div className="grid grid-cols-2 gap-1.5 mt-1">
                  <button
                    disabled={!me.activePokemon || isBusy}
                    onClick={() => onAction('DEFEND')}
                    className="py-2 rounded-lg bg-sky-500/20 border border-sky-400/50 hover:bg-sky-500/35 text-sky-200 text-xs font-bold cursor-pointer disabled:opacity-40"
                  >
                    🛡️ Guard
                  </button>
                  <button
                    disabled={isBusy}
                    onClick={() => onAction('END_TURN')}
                    className="py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-xs font-bold cursor-pointer"
                  >
                    End Turn →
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
                  isHighlighted={energyMode || mustPromote}
                  animationClass={isSummonEvent && evt.actorId === myPlayerId ? 'animate-card-slam' : ''}
                  onClick={() => handleFieldCardClick(card, true)}
                  onInspect={() => onInspectCard(card.card)}
                />
              ) : (
                <div
                  key={i}
                  className="w-20 h-28 rounded-xl border border-dashed border-emerald-300/25 bg-black/20 flex items-center justify-center text-[10px] text-emerald-200/40"
                >
                  Bench
                </div>
              )
            )}
          </div>
        </div>

        <div className="mt-2 bg-slate-950/75 rounded-xl p-3 border border-white/10 z-10">
          <div className="flex justify-between items-center mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
              Your Hand ({me.hand.length}) —{' '}
              {isMyTurn ? 'Click to Play • Hover Info or Right-Click to Inspect' : 'Wait for your turn'}
            </span>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-2 pt-2 px-1">
            {me.hand.map((card) => (
              <div key={card.instanceId} className="shrink-0">
                <GameCard
                  instance={card}
                  size="md"
                  isHighlighted={isMyTurn && !me.activePokemon && card.card.cardKind !== 'TRAINER'}
                  onClick={
                    isMyTurn && !isBusy
                      ? () => {
                          if (!muted && card.card.cardKind !== 'TRAINER') soundFx.cardPlay();
                          onAction('PLAY_TO_BENCH', { instanceId: card.instanceId });
                        }
                      : undefined
                  }
                  onInspect={() => onInspectCard(card.card)}
                />
              </div>
            ))}
          </div>
        </div>

        {gameState.status === 'FINISHED' && (
          <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-sm flex flex-col items-center justify-center z-40 p-6 text-center">
            <p className="text-amber-400 font-bold tracking-widest uppercase text-sm mb-2">
              Match Complete
            </p>
            <h2 className="text-4xl md:text-5xl font-black text-white mb-6">
              {gameState.winnerId === myPlayerId ? '🏆 VICTORY!' : '💀 DEFEAT'}
            </h2>
            <button
              onClick={() => onAction('RESET_GAME')}
              className="bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-black px-8 py-3 rounded-full text-lg shadow-lg hover:scale-105 transition-transform cursor-pointer"
            >
              Play Rematch
            </button>
          </div>
        )}
      </div>

      <aside className="lg:col-span-3 bg-slate-900 border border-slate-700 rounded-2xl p-4 flex flex-col h-[78vh]">
        <div className="grid grid-cols-2 gap-1 bg-slate-950 p-1 rounded-xl mb-3 text-xs font-black">
          <button
            onClick={() => setSidebarTab('chat')}
            className={`py-2 rounded-lg cursor-pointer ${
              sidebarTab === 'chat' ? 'bg-amber-400 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            💬 Chat ({chatMessages.length})
          </button>
          <button
            onClick={() => setSidebarTab('log')}
            className={`py-2 rounded-lg cursor-pointer ${
              sidebarTab === 'log' ? 'bg-amber-400 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            📜 Log
          </button>
        </div>

        <div className="flex-1 overflow-hidden">
          {sidebarTab === 'chat' ? (
            <RoomChat
              roomId={roomId}
              messages={chatMessages}
              senderName={myDisplayName}
              senderAvatar={myAvatar}
              seat={myPlayerId}
            />
          ) : (
            <div className="h-full overflow-y-auto space-y-2 pr-1 text-xs">
              {[...gameState.log].reverse().map((entry, idx) => (
                <div
                  key={idx}
                  className="bg-slate-800/80 border border-slate-700/70 rounded-lg p-2.5 text-slate-200 leading-relaxed"
                >
                  {entry}
                </div>
              ))}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};