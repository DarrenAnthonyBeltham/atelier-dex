'use client';

import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import {
  BotDifficulty,
  ChatMessage,
  GameState,
  RoomVisibility,
  SavedDeckSlot,
} from '@/types/tcg';
import { topDecks } from '@/lib/metaData';
import { BOT_PROFILES } from '@/lib/botEngine';
import { RoomChat } from './RoomChat';

interface BattleLobbyProps {
  gameState: GameState;
  clientId: string;
  mySeat: 'player1' | 'player2' | null;
  activeName: string;
  activeAvatar: string;
  savedDecks: SavedDeckSlot[];
  chatMessages: ChatMessage[];
  isBusy: boolean;
  onClaimSeat: (seat: 'player1' | 'player2') => Promise<void>;
  onLeaveSeat: () => Promise<void>;
  onSetPlayerDeck: (deckId: string, customPokemon?: string[], forBot?: boolean) => Promise<void>;
  onAddBot: (difficulty: BotDifficulty) => Promise<void>;
  onRemoveBot: () => Promise<void>;
  onUpdateSettings: (settings: {
    visibility?: RoomVisibility;
    deckId?: string;
    customPokemon?: string[];
  }) => Promise<void>;
  onStartMatch: () => Promise<void>;
  onOpenAuth: () => void;
}

const VISIBILITY_OPTIONS: { value: RoomVisibility; label: string; desc: string }[] = [
  { value: 'PUBLIC', label: 'Public', desc: 'Listed on Stadium Browser' },
  { value: 'FRIENDS_ONLY', label: 'Friends Only', desc: 'Only added friends can join' },
  { value: 'PRIVATE', label: 'Private', desc: 'Invite code only' },
];

const BOT_TIERS: BotDifficulty[] = ['ROOKIE', 'GYM_LEADER', 'CHAMPION'];

function getDeckDisplayName(deckId?: string): string {
  if (deckId === 'custom') return 'Custom League Deck';
  return topDecks.find((d) => d.id === deckId)?.name || topDecks[0].name;
}

export const BattleLobby = ({
  gameState,
  clientId,
  mySeat,
  activeName,
  activeAvatar,
  savedDecks,
  chatMessages,
  isBusy,
  onClaimSeat,
  onLeaveSeat,
  onSetPlayerDeck,
  onAddBot,
  onRemoveBot,
  onUpdateSettings,
  onStartMatch,
  onOpenAuth,
}: BattleLobbyProps) => {
  const rootRef = useRef<HTMLDivElement>(null);

  const p1 = gameState.players[0];
  const p2 = gameState.players[1];

  const p1Taken = Boolean(p1.occupiedBy);
  const p2Taken = Boolean(p2.occupiedBy);
  const p1IsMe = !p1.isBot && p1.occupiedBy === clientId;
  const p2IsMe = !p2.isBot && p2.occupiedBy === clientId;
  const myPlayerObj = p1IsMe ? p1 : p2IsMe ? p2 : null;
  const hasBot = Boolean(p1.isBot || p2.isBot);
  const playerCount = (p1Taken ? 1 : 0) + (p2Taken ? 1 : 0);

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from('.lobby-p1', {
        x: -45,
        opacity: 0,
        duration: 0.65,
        ease: 'power3.out',
      });
      gsap.from('.lobby-p2', {
        x: 45,
        opacity: 0,
        duration: 0.65,
        ease: 'power3.out',
      });
      gsap.from('.lobby-vs', {
        scale: 0.4,
        opacity: 0,
        duration: 0.55,
        delay: 0.15,
        ease: 'back.out(1.8)',
      });
      gsap.to('.lobby-vs-ring', {
        rotation: 360,
        duration: 14,
        repeat: -1,
        ease: 'none',
      });
    }, rootRef);

    return () => ctx.revert();
  }, []);

  useEffect(() => {
    const ctx = gsap.context(() => {
      if (p1Taken) {
        gsap.fromTo(
          '.lobby-p1-lock',
          { scale: 1.2, opacity: 0 },
          { scale: 1, opacity: 1, duration: 0.4, ease: 'back.out(1.7)' }
        );
      }
      if (p2Taken) {
        gsap.fromTo(
          '.lobby-p2-lock',
          { scale: 1.2, opacity: 0 },
          { scale: 1, opacity: 1, duration: 0.4, ease: 'back.out(1.7)' }
        );
      }
    }, rootRef);
    return () => ctx.revert();
  }, [p1Taken, p2Taken]);

  return (
    <div ref={rootRef} className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className="lg:col-span-9 space-y-5">
        <div className="rounded-3xl bg-[#0B1222] border border-white/10 overflow-hidden shadow-[0_24px_70px_rgba(0,0,0,0.65)]">
          <div className="h-1.5 w-full bg-gradient-to-r from-[#E3350D] via-[#FFCB05] to-[#2A75BB]" />

          <div className="p-5 md:p-7">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-white/10">
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="text-[10px] font-black uppercase tracking-[0.22em] text-[#FFCB05]">
                    Pre-Battle Stadium Lobby
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-[11px] font-black">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    {playerCount}/2 Challengers
                  </span>
                  {hasBot && (
                    <span className="px-2.5 py-0.5 rounded-full bg-purple-500/20 border border-purple-400/45 text-purple-200 text-[11px] font-black">
                      AI Gym Leader Active
                    </span>
                  )}
                </div>
                <h1 className="text-2xl md:text-3xl font-black uppercase tracking-tight text-white mt-1">
                  Lock Your Seat & Deck
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 bg-[#070B14] p-1 rounded-xl border border-white/10">
                {VISIBILITY_OPTIONS.map((opt) => {
                  const selected = gameState.visibility === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={isBusy}
                      title={opt.desc}
                      onClick={() => onUpdateSettings({ visibility: opt.value })}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                        selected
                          ? opt.value === 'PUBLIC'
                            ? 'bg-emerald-500 text-slate-950'
                            : opt.value === 'FRIENDS_ONLY'
                            ? 'bg-[#FFCB05] text-slate-950'
                            : 'bg-slate-600 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="relative grid grid-cols-1 md:grid-cols-11 gap-4 items-center my-7">
              <div
                className={`lobby-p1 md:col-span-5 relative rounded-2xl p-6 border-2 transition-all overflow-hidden ${
                  p1IsMe
                    ? 'bg-gradient-to-br from-[#3A1010] via-[#170C16] to-[#0B1222] border-[#E3350D] shadow-[0_0_35px_rgba(227,53,13,0.3)]'
                    : p1Taken
                    ? 'bg-[#120F1A] border-[#E3350D]/45 opacity-95'
                    : 'bg-[#0D1426] border-dashed border-white/20 hover:border-[#E3350D]/80'
                }`}
              >
                <div className="flex items-center justify-between mb-4">
                  <span className="text-[11px] font-black uppercase tracking-[0.2em] text-[#FF7A59]">
                    Red Corner · Player 1
                  </span>
                  {p1Taken ? (
                    <span className="lobby-p1-lock px-2.5 py-0.5 rounded-md bg-[#E3350D] text-white text-[10px] font-black uppercase tracking-wider">
                      {p1IsMe ? 'Your Seat' : p1.isBot ? 'AI Bot' : 'Locked'}
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-md bg-white/5 border border-white/10 text-slate-400 text-[10px] font-bold uppercase">
                      Open
                    </span>
                  )}
                </div>

                {p1Taken ? (
                  <div className="flex flex-col items-center text-center py-2">
                    <div className="w-20 h-20 rounded-2xl bg-[#070B14] border-2 border-[#E3350D] flex items-center justify-center text-4xl shadow-lg mb-3">
                      {p1.avatar}
                    </div>
                    <h3 className="text-xl font-black text-white">{p1.name}</h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Deck: <strong className="text-[#FFCB05]">{getDeckDisplayName(p1.deckId || gameState.deckId)}</strong>
                    </p>
                    {p1IsMe ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={onLeaveSeat}
                        className="mt-4 px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-bold text-slate-300 cursor-pointer"
                      >
                        Switch / Vacate Seat
                      </button>
                    ) : p1.isBot ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={onRemoveBot}
                        className="mt-4 px-4 py-2 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/50 text-xs font-bold text-rose-200 cursor-pointer"
                      >
                        Remove AI Bot
                      </button>
                    ) : (
                      <div className="mt-4 px-4 py-2 rounded-lg bg-[#E3350D]/15 border border-[#E3350D]/40 text-xs font-black uppercase tracking-wider text-[#FF7A59]">
                        Seat Claimed — Pick Player 2
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-col items-center text-center py-4">
                    <div className="w-20 h-20 rounded-2xl bg-[#070B14] border-2 border-dashed border-white/15 flex items-center justify-center text-3xl text-slate-600 mb-3">
                      ?
                    </div>
                    <p className="text-sm font-bold text-slate-300">Waiting for Player 1</p>
                    <p className="text-xs text-slate-500 mt-0.5">Coin flip decides Turn 1</p>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onClaimSeat('player1')}
                      className="mt-5 w-full py-3.5 rounded-xl bg-[#E3350D] hover:bg-[#F0441C] text-white font-black uppercase tracking-wider text-xs border-b-4 border-[#991B1B] active:border-b-0 active:translate-y-0.5 transition-all cursor-pointer disabled:opacity-50"
                    >
                      Claim Player 1
                    </button>
                  </div>
                )}
              </div>

              <div className="lobby-vs md:col-span-1 flex items-center justify-center py-2">
                <div className="relative w-16 h-16 flex items-center justify-center">
                  <div className="lobby-vs-ring absolute inset-0 rounded-full border-2 border-dashed border-[#FFCB05]/60" />
                  <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[#FFCB05] to-[#E3350D] text-[#070B14] font-black text-lg flex items-center justify-center shadow-[0_0_25px_rgba(255,203,5,0.55)]">
                    VS
                  </div>
                </div>
              </div>

              <div
                className={`lobby-p2 md:col-span-5 relative rounded-2xl p-6 border-2 transition-all overflow-hidden ${
                  p2IsMe
                    ? 'bg-gradient-to-br from-[#0F2442] via-[#0D182D] to-[#0B1222] border-[#2A75BB] shadow-[0_0_35px_rgba(42,117,187,0.35)]'
                    : p2Taken
                    ? 'bg-[#0F1524] border-[#2A75BB]/45 opacity-95'
                    : p1Taken && !p1IsMe
                    ? 'bg-[#0D182E] border-[#38BDF8] shadow-[0_0_28px_rgba(56,189,248,0.28)]'
                    : 'bg-[#0D1426] border-dashed border-white/20 hover:border-[#2A75BB]/80'
                }`}
              >
                <div className="flex items-center justify-between mb-4">
                  <span className="text-[11px] font-black uppercase tracking-[0.2em] text-[#60B4FF]">
                    Blue Corner · Player 2
                  </span>
                  {p2Taken ? (
                    <span className="lobby-p2-lock px-2.5 py-0.5 rounded-md bg-[#2A75BB] text-white text-[10px] font-black uppercase tracking-wider">
                      {p2IsMe ? 'Your Seat' : p2.isBot ? 'AI Bot' : 'Locked'}
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-md bg-sky-500/15 border border-sky-400/40 text-sky-300 text-[10px] font-bold uppercase">
                      {p1Taken && !p1IsMe ? 'Open For You' : 'Open'}
                    </span>
                  )}
                </div>

                {p2Taken ? (
                  <div className="flex flex-col items-center text-center py-2">
                    <div className="w-20 h-20 rounded-2xl bg-[#070B14] border-2 border-[#2A75BB] flex items-center justify-center text-4xl shadow-lg mb-3">
                      {p2.avatar}
                    </div>
                    <h3 className="text-xl font-black text-white">{p2.name}</h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Deck: <strong className="text-[#FFCB05]">{getDeckDisplayName(p2.deckId || gameState.deckId)}</strong>
                    </p>
                    {p2IsMe ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={onLeaveSeat}
                        className="mt-4 px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-bold text-slate-300 cursor-pointer"
                      >
                        Switch / Vacate Seat
                      </button>
                    ) : p2.isBot ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={onRemoveBot}
                        className="mt-4 px-4 py-2 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/50 text-xs font-bold text-rose-200 cursor-pointer"
                      >
                        Remove AI Bot
                      </button>
                    ) : (
                      <div className="mt-4 px-4 py-2 rounded-lg bg-[#2A75BB]/20 border border-[#2A75BB]/50 text-xs font-black uppercase tracking-wider text-[#60B4FF]">
                        Seat Claimed — Pick Player 1
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-col items-center text-center py-3">
                    <div className="w-16 h-16 rounded-2xl bg-[#070B14] border-2 border-dashed border-white/15 flex items-center justify-center text-2xl text-slate-600 mb-2.5">
                      ?
                    </div>
                    <p className="text-sm font-bold text-slate-300">Open Challenger Slot</p>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onClaimSeat('player2')}
                      className={`mt-3 w-full py-3 rounded-xl bg-[#2A75BB] hover:bg-[#3585D1] text-white font-black uppercase tracking-wider text-xs border-b-4 border-[#1B4D7E] active:border-b-0 active:translate-y-0.5 transition-all cursor-pointer disabled:opacity-50 ${
                        p1Taken && !p1IsMe ? 'animate-pulse' : ''
                      }`}
                    >
                      Claim Player 2
                    </button>

                    {!hasBot && mySeat && (
                      <div className="w-full mt-3 pt-3 border-t border-white/10">
                        <span className="block text-[10px] font-black uppercase tracking-widest text-purple-300 mb-2">
                          Or Summon Solo AI Opponent
                        </span>
                        <div className="grid grid-cols-3 gap-1.5">
                          {BOT_TIERS.map((tier) => (
                            <button
                              key={tier}
                              type="button"
                              disabled={isBusy}
                              onClick={() => onAddBot(tier)}
                              className="py-1.5 px-1 rounded-lg bg-purple-600/20 hover:bg-purple-600/40 border border-purple-400/45 text-[10px] font-black text-purple-100 cursor-pointer transition-colors"
                            >
                              {BOT_PROFILES[tier].avatar}{' '}
                              {tier === 'ROOKIE'
                                ? 'Rookie'
                                : tier === 'GYM_LEADER'
                                ? 'Gym'
                                : 'Champ'}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="bg-[#070B14] border border-white/10 rounded-2xl p-4 mb-6">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <span className="text-[11px] font-black uppercase tracking-widest text-slate-400">
                  {myPlayerObj ? `Your Personal Deck (${myPlayerObj.name}): ` : 'Select Deck After Claiming Seat: '}
                  <strong className="text-[#FFCB05]">
                    {getDeckDisplayName(myPlayerObj?.deckId || gameState.deckId)}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="text-xs font-bold text-sky-400 hover:text-sky-300 cursor-pointer"
                >
                  Identity: {activeAvatar} {activeName} ✎
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                {savedDecks.map((slot) => {
                  const isSelected =
                    myPlayerObj?.deckId === 'custom' &&
                    JSON.stringify(myPlayerObj.customPokemon || []) === JSON.stringify(slot.pokemon);
                  return (
                    <button
                      key={slot.id}
                      type="button"
                      disabled={isBusy || !mySeat}
                      onClick={() => onSetPlayerDeck('custom', slot.pokemon)}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer disabled:opacity-50 ${
                        isSelected
                          ? 'bg-[#FFCB05]/20 border-[#FFCB05] text-white'
                          : 'bg-[#0D1426] border-[#FFCB05]/30 text-slate-300 hover:border-[#FFCB05]/70'
                      }`}
                    >
                      <div className="text-[9px] font-black uppercase text-[#FFCB05]">
                        ★ Custom Slot
                      </div>
                      <div className="text-xs font-extrabold truncate">{slot.name}</div>
                    </button>
                  );
                })}

                {topDecks.map((deck) => {
                  const currentDeckId = myPlayerObj?.deckId || gameState.deckId;
                  const isSelected = currentDeckId === deck.id;
                  return (
                    <button
                      key={deck.id}
                      type="button"
                      disabled={isBusy || !mySeat}
                      onClick={() => onSetPlayerDeck(deck.id)}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer disabled:opacity-50 ${
                        isSelected
                          ? 'bg-[#FFCB05]/15 border-[#FFCB05] text-white'
                          : 'bg-[#0D1426] border-white/10 text-slate-400 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <div className={`h-1 w-7 rounded-full bg-gradient-to-r ${deck.themeColor}`} />
                        <span className="text-[9px] font-bold uppercase text-slate-500">
                          {deck.playstyle}
                        </span>
                      </div>
                      <div className="text-xs font-extrabold truncate">{deck.name}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
              <p className="text-xs text-slate-400">
                {playerCount === 2
                  ? 'Both challengers locked with independent decks! Opening coin flip decides Turn 1.'
                  : playerCount === 1
                  ? 'Invite a friend with the 5-letter code, or summon an AI Opponent above for instant solo play.'
                  : 'Claim an open corner above to choose your personal deck.'}
              </p>

              <button
                type="button"
                disabled={!mySeat || isBusy}
                onClick={onStartMatch}
                className={`w-full sm:w-auto px-8 py-4 rounded-xl font-black uppercase tracking-wider text-sm transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  playerCount === 2
                    ? 'bg-[#FFCB05] hover:bg-[#FFD633] text-[#070B14] border-b-4 border-[#B48A00] shadow-[0_0_32px_rgba(255,203,5,0.45)]'
                    : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 border-b-4 border-emerald-700'
                }`}
              >
                {isBusy
                  ? 'Preparing Stadium...'
                  : hasBot
                  ? 'Launch Solo vs AI'
                  : playerCount === 2
                  ? 'Launch 1v1 Battle'
                  : 'Start Match Now'}
              </button>
            </div>
          </div>
        </div>
      </div>

      <aside className="lg:col-span-3 bg-[#0B1222] border border-white/10 rounded-3xl p-4 flex flex-col h-[540px] lg:h-auto">
        <div className="flex items-center justify-between border-b border-white/10 pb-3 mb-3">
          <h3 className="text-xs font-black uppercase tracking-widest text-[#FFCB05]">
            Lobby Chat
          </h3>
          <span className="text-[10px] font-bold text-slate-400">
            {chatMessages.length} msgs
          </span>
        </div>
        <div className="flex-1 overflow-hidden">
          <RoomChat
            roomId={gameState.gameId}
            messages={chatMessages}
            senderName={activeName}
            senderAvatar={activeAvatar}
            seat={mySeat || 'spectator'}
          />
        </div>
      </aside>
    </div>
  );
};