'use client';

import { useEffect, useRef, useState } from 'react';
import { ChatMessage } from '@/types/tcg';

interface RoomChatProps {
  roomId: string;
  messages: ChatMessage[];
  senderName: string;
  senderAvatar: string;
  seat?: 'player1' | 'player2' | 'spectator';
}

const QUICK_EMOTES = ['🔥 Nice move!', '⚡ Watch out!', '🛡️ Good block!', '🏆 GG!'];

export const RoomChat = ({
  roomId,
  messages,
  senderName,
  senderAvatar,
  seat,
}: RoomChatProps) => {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const sendMessage = async (text: string) => {
    if (!text.trim() || sending) return;
    setSending(true);
    try {
      await fetch('/api/room-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId, text: text.trim(), senderName, senderAvatar, seat }),
      });
      setInput('');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto space-y-2 pr-1 text-xs">
        {messages.length === 0 ? (
          <p className="text-slate-500 text-center py-8 italic">
            No messages yet. Say hello to your opponent!
          </p>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className="bg-slate-800/80 border border-slate-700/70 rounded-xl p-2.5"
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="font-bold text-amber-300 flex items-center gap-1">
                  <span>{m.senderAvatar}</span>
                  <span>{m.senderName}</span>
                </span>
                <span className="text-[10px] text-slate-500">
                  {new Date(m.timestamp).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
              <p className="text-slate-200 break-words">{m.text}</p>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>

      <div className="flex flex-wrap gap-1 my-2">
        {QUICK_EMOTES.map((emote) => (
          <button
            key={emote}
            type="button"
            onClick={() => sendMessage(emote)}
            className="text-[10px] bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 px-2 py-1 rounded-full cursor-pointer"
          >
            {emote}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(input);
        }}
        className="flex gap-1.5"
      >
        <input
          type="text"
          maxLength={180}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Message room..."
          className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          className="bg-amber-400 hover:bg-amber-300 text-slate-950 font-black px-3 py-2 rounded-lg text-xs cursor-pointer disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </div>
  );
};