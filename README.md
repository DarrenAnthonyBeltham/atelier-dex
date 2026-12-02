# AtelierDex — 3D Multiplayer Pokémon TCG Stadium

**AtelierDex** is a full-stack, real-time multiplayer Pokémon Trading Card Game (TCG) web arena that combines classic tabletop card strategy with interactive 3D WebGL visual effects, procedural sound design, and server-authoritative competitive play.

Built from the ground up as a complete browser-based game experience, AtelierDex lets Trainers forge custom decks, challenge friends in live 1v1 rooms, battle adaptive AI Gym Leaders solo, and climb a global ELO ranked ladder.

---

## Why We Built AtelierDex

Browser card games often feel flat, static, or vulnerable to client-side tampering. AtelierDex was engineered to solve both sides of the experience:

1. **Tactile Stadium Atmosphere:** Every card slam, elemental attack, guard shield, and coin flip is brought to life with **Three.js** particle and 3D mesh effects, **GSAP** motion choreography, holographic 3D card tilt physics, and synthesized **Web Audio API** cardstock and battle sound effects.
2. **Fair, Server-Authoritative Multiplayer:** All game rules, damage multipliers, RNG coin flips, and hidden card states are computed and validated strictly on the server—preventing DevTools hand peeking or client-side move spoofing.

---

## Key Features

### ⚔️ Real-Time 1v1 & Solo AI Battle Arena
* **Unique 5-Letter Stadium Codes:** Collision-free room allocation supporting **Public**, **Friends Only**, and **Private** visibility modes with a live open-lobby browser and automatic cleanup when rooms empty.
* **Real-Time Seat Locking & Spectator Mode:** Players claim Red (Player 1) or Blue (Player 2) corners with independent decks, while additional viewers can watch live matches with camera flip controls and redacted hands.
* **Solo AI Gym Leaders:** Practice or earn ranked ELO anytime against three server-side AI tiers—**Rookie**, **Gym Leader**, and **Champion**—featuring stepped turns, type-counter prioritization, and Trainer item usage.
* **Tactical TCG Mechanics:**
  * **10-Element Matchup Matrix** (including **Wind**) with `1.5×` counter bonuses and `0.75×` resistances.
  * **Aegis Guard** (`-50%` damage shield), **Burn / Poison / Paralysis** status conditions, **Three.js 3D Coin Flips**, a **45-second turn timer**, and **mutual rematch voting**.
  * **8 Tactical Trainer Cards** (*Hyper Potion*, *Professor's Research*, *Energy Turbo*, *Boss's Orders*, *Crushing Hammer*, *Escape Switch*, *Choice Belt*, and *Bravery Charm*) with interactive bench target selection.

### 🃏 Deck Forge & Collector's Holographic Vault
* **Multi-Slot Custom Deck Builder:** Search playable Pokémon cards via **TCGdex**, filter by element, analyze counter coverage, and save up to **5 named custom deck slots** alongside **8 ready-to-play League preset decks**.
* **3D Holographic Card Inspector:** Hover or click any card to inspect it in a 3D tilt vault enriched with **PokéAPI** base stats (`HP`, `ATK`, `DEF`, `SP.ATK`, `SP.DEF`, `SPD`), evolution lineage, Pokédex lore, collector number, rarity, and illustrator credits.
* **3D Pokédex Discovery:** Interactive homepage showcase pairing Three.js orbiting elemental crystals with GSAP stat animations and randomized Pokémon dossiers.

### 🏆 Competitive Ranked Ladder & Social Hub
* **Global ELO Leaderboard:** Powered by Redis Sorted Sets, ranking Trainers across four tiers—**Poké Ball**, **Great Ball**, **Ultra Ball**, and **Master Ball**—with win rates and active win streaks.
* **Trainer Accounts & Friends System:** Persistent profiles with match history, customizable avatars, friend lists, one-click Friends-Only battle invites, and real-time in-room chat.

---

## Architecture & Security

AtelierDex runs on a serverless full-stack architecture designed for low-latency multiplayer synchronization and anti-cheat integrity:

| Layer | Technology | Responsibility |
| :--- | :--- | :--- |
| **Frontend & UI** | Next.js (App Router), React, TypeScript, Tailwind CSS | Responsive stadium UI, Deck Forge, Leaderboard, and mobile slide-over chat/log drawer |
| **3D, Motion & Audio** | Three.js, GSAP, Web Audio API | 3D combat VFX, spinning 3D coin flips, coverflow card carousel, and procedural SFX |
| **Backend Engine** | Next.js Serverless API Routes (`Node.js`) | Turn validation, damage/status resolution, AI bot engine, and external API caching |
| **Database & Caching** | Redis | Room state persistence, active lobby registry, ELO sorted sets, rate limits, and user profiles |
| **Realtime Sync** | Pusher Channels | Instant WebSocket state broadcasts and live room chat |
| **Card & Lore Data** | TCGdex API & PokéAPI | Official card scans, movesets, illustrator metadata, species lore, and base stats |

### Anti-Cheat & Account Protection
* **Server-Side Hand & Deck Redaction:** Before any game state leaves the API, opponent hands, draw decks, prize piles, and raw session identifiers are masked on the server.
* **Authoritative Combat & RNG:** Damage math, energy caps, status checks (`crypto.randomInt`), and seat ownership are verified server-side on every action.
* **Hardened Authentication:** Passwords are salted and hashed with `scrypt`, sessions use HMAC-SHA256 signed `httpOnly` cookies, and login/registration endpoints are protected by Redis-backed rate limiting.

---

## Developer

Created and engineered by **Darren Anthony Beltham** ([@DarrenAB7](https://github.com/DarrenAB7)).
