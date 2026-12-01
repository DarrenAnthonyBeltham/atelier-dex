'use client';

import { CardInstance, StatusCondition } from '@/types/tcg';
import Image from 'next/image';

interface GameCardProps {
  instance?: CardInstance;
  isFaceDown?: boolean;
  isHighlighted?: boolean;
  isGuarding?: boolean;
  animationClass?: string;
  size?: 'sm' | 'md' | 'lg';
  onClick?: () => void;
  onInspect?: () => void;
}

const sizeClasses = {
  sm: 'w-20 h-28',
  md: 'w-24 h-36 md:w-28 md:h-40',
  lg: 'w-32 h-44 md:w-36 md:h-52',
};

const TRAINER_ACCENTS: Record<string, string> = {
  HEAL_40: 'from-emerald-500/35 via-slate-900 to-teal-950 border-emerald-400/80',
  DRAW_2: 'from-sky-500/35 via-slate-900 to-indigo-950 border-sky-400/80',
  ENERGY_TURBO: 'from-amber-400/35 via-slate-900 to-orange-950 border-amber-400/80',
  BOSS_ORDERS: 'from-purple-500/35 via-slate-900 to-rose-950 border-purple-400/80',
  CRUSHING_HAMMER: 'from-slate-400/35 via-slate-900 to-zinc-950 border-slate-300/80',
  FREE_SWITCH: 'from-cyan-400/35 via-slate-900 to-sky-950 border-cyan-300/80',
  PIERCE_30: 'from-orange-500/35 via-slate-900 to-red-950 border-orange-400/80',
  AEGIS_CHARM: 'from-blue-500/35 via-slate-900 to-indigo-950 border-sky-400/80',
};

const STATUS_BADGE: Record<StatusCondition, { label: string; style: string }> = {
  BURNED: {
    label: '🔥 BURN',
    style: 'bg-orange-600 text-white border-orange-300',
  },
  POISONED: {
    label: '☠️ PSN',
    style: 'bg-purple-700 text-purple-100 border-purple-300',
  },
  PARALYZED: {
    label: '⚡ PAR',
    style: 'bg-amber-400 text-slate-950 border-white',
  },
};

export const GameCard = ({
  instance,
  isFaceDown = false,
  isHighlighted = false,
  isGuarding = false,
  animationClass = '',
  size = 'md',
  onClick,
  onInspect,
}: GameCardProps) => {
  if (isFaceDown || !instance || instance.card.id === 'hidden-card') {
    return (
      <div
        className={`${sizeClasses[size]} rounded-xl bg-gradient-to-br from-blue-800 via-indigo-900 to-slate-900 border-2 border-amber-400/80 shadow-lg flex items-center justify-center select-none`}
      >
        <div className="w-10 h-10 rounded-full border-2 border-amber-300/70 bg-gradient-to-b from-red-600 via-red-600 to-white flex items-center justify-center shadow-inner">
          <div className="w-3 h-3 rounded-full bg-white border-2 border-slate-900" />
        </div>
      </div>
    );
  }

  const isTrainer = instance.card.cardKind === 'TRAINER';
  const hasImage = Boolean(instance.card.images?.small);

  if (isTrainer) {
    const accent =
      TRAINER_ACCENTS[instance.card.trainerEffect || ''] ||
      'from-amber-500/25 via-slate-900 to-slate-950 border-amber-400/80';

    return (
      <div
        onClick={onClick}
        onContextMenu={(e) => {
          if (onInspect) {
            e.preventDefault();
            onInspect();
          }
        }}
        className={`relative group ${sizeClasses[size]} rounded-xl border-2 overflow-hidden shadow-xl select-none transition-all duration-200 bg-gradient-to-b ${accent} ${
          onClick
            ? 'cursor-pointer hover:-translate-y-2 hover:scale-105 hover:shadow-[0_0_24px_rgba(251,191,36,0.45)]'
            : ''
        } ${isHighlighted ? 'ring-2 ring-[#FFCB05]' : ''} ${animationClass}`}
      >
        {hasImage ? (
          <Image
            src={instance.card.images.small}
            alt={instance.card.name}
            fill
            sizes="160px"
            className="object-cover"
          />
        ) : (
          <div className="w-full h-full p-2 flex flex-col items-center justify-center text-center">
            <div className="w-10 h-10 rounded-full border border-amber-300/70 bg-amber-400/15 flex items-center justify-center text-amber-300 font-black text-base mb-1.5">
              ★
            </div>
            <p className="text-[11px] font-black text-white leading-tight">{instance.card.name}</p>
          </div>
        )}

        <span className="absolute top-1 right-1 bg-amber-400 text-slate-950 text-[8px] font-black uppercase px-1.5 py-0.5 rounded shadow">
          Trainer
        </span>

        {onInspect && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onInspect();
            }}
            className="absolute top-1 left-1 opacity-0 group-hover:opacity-100 transition-opacity bg-black/85 text-white text-[10px] px-1.5 py-0.5 rounded-md hover:bg-amber-400 hover:text-black font-bold cursor-pointer z-10"
          >
            Info
          </button>
        )}

        <div className="absolute bottom-0 inset-x-0 bg-slate-950/90 backdrop-blur-sm px-1.5 py-1 border-t border-amber-400/30">
          <p className="text-[10px] font-black text-amber-300 truncate leading-tight">
            {instance.card.name}
          </p>
        </div>
      </div>
    );
  }

  const hpPct = Math.max(0, Math.min(100, (instance.currentHp / Math.max(1, instance.maxHp)) * 100));
  const hpColor = hpPct > 50 ? 'bg-emerald-400' : hpPct > 25 ? 'bg-amber-400' : 'bg-rose-500';
  const statusBadge = instance.status ? STATUS_BADGE[instance.status] : null;

  return (
    <div
      onClick={onClick}
      onContextMenu={(e) => {
        if (onInspect) {
          e.preventDefault();
          onInspect();
        }
      }}
      className={`relative group ${sizeClasses[size]} rounded-xl transition-all duration-200 select-none ${animationClass} ${
        onClick ? 'cursor-pointer hover:-translate-y-2 hover:scale-105' : ''
      } ${
        isGuarding
          ? 'ring-4 ring-sky-400 shadow-[0_0_28px_rgba(56,189,248,0.85)]'
          : isHighlighted
          ? 'ring-2 ring-amber-400 shadow-[0_0_22px_rgba(251,191,36,0.75)]'
          : 'shadow-xl'
      }`}
    >
      <Image
        src={instance.card.images.small}
        alt={instance.card.name}
        fill
        sizes="160px"
        className="object-cover rounded-xl border border-white/20"
      />

      {isGuarding && (
        <div className="absolute -top-2.5 left-1/2 -translate-x-1/2 bg-sky-400 text-slate-950 font-black text-[10px] px-2 py-0.5 rounded-full shadow-md border border-white whitespace-nowrap z-10">
          🛡️ GUARD
        </div>
      )}

      {instance.energy > 0 && (
        <div className="absolute -top-2 -right-2 bg-amber-400 text-slate-950 font-extrabold text-xs px-2 py-0.5 rounded-full shadow-md border-2 border-slate-900 flex items-center gap-0.5 z-10">
          <span>⚡</span>
          <span>{instance.energy}</span>
        </div>
      )}

      {statusBadge && (
        <div
          className={`absolute bottom-9 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full border text-[9px] font-black uppercase tracking-wider shadow-lg whitespace-nowrap z-10 ${statusBadge.style}`}
        >
          {statusBadge.label}
        </div>
      )}

      {onInspect && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onInspect();
          }}
          className="absolute top-1 left-1 opacity-0 group-hover:opacity-100 transition-opacity bg-black/80 text-white text-[10px] px-1.5 py-0.5 rounded-md hover:bg-amber-400 hover:text-black font-bold cursor-pointer z-10"
        >
          Info
        </button>
      )}

      <div className="absolute bottom-0 inset-x-0 bg-slate-950/90 backdrop-blur-sm px-1.5 py-1 rounded-b-xl border-t border-white/10">
        <div className="flex justify-between text-[10px] font-bold text-white leading-none mb-1">
          <span className="truncate max-w-[65%]">{instance.card.name}</span>
          <span>
            {instance.currentHp}/{instance.maxHp}
          </span>
        </div>
        <div className="w-full h-1.5 bg-slate-700 rounded-full overflow-hidden">
          <div
            className={`h-full ${hpColor} transition-all duration-300`}
            style={{ width: `${hpPct}%` }}
          />
        </div>
      </div>
    </div>
  );
};