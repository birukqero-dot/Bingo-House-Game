# Workspace

## Overview

**EthioRika Bingo** - A Telegram Mini App for playing multiplayer Bingo with Ethiopian Birr (ETB). 

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)
- **Frontend**: React + Vite, TailwindCSS, Framer Motion, wouter

## EthioRika Bingo Features

- **Dark Theme** Telegram Mini App UI
- **Multiplayer Bingo** - 5x5 grid with BINGO columns (1-75 numbers)
- **Stakes**: 10, 20, 30, 50 ETB
- **Card Selection**: Users pick 1-2 cards; cost = stake × num cards
- **Live Number Drawing**: Random number every 7 seconds, shown as animated bingo balls
- **Waiting Room**: 40-second countdown, starts when ≥2 players join
- **Signup Bonus**: 20 ETB free for new users
- **Referral System**: 2 ETB per referred user
- **Deposit**: Telebirr (0921227131) and CBE (1000215885724)
- **Withdrawal**: Requires 100 ETB minimum deposit to withdraw bonus
- **Admin Panel**: User management, transaction approval, balance adjustment, broadcast, game settings

## Admin Details

- **Owner Telegram ID**: 7014351193 (@AWGEBB)
- **Admin access**: Automatically granted to Telegram ID 7014351193
- **Payment**: Telebirr 0921227131 | CBE 1000215885724

## Auth

- Users auto-register via Telegram WebApp `initDataUnsafe.user`
- In non-Telegram environments, a demo user (`demo_user_123`) is used
- Telegram ID stored in `localStorage` as `ethiorika_telegram_id` (migrated from `panda_bingo_telegram_id`)
- Browser-based sign-in uses the Telegram Login Widget; payload is verified with `TELEGRAM_BOT_TOKEN` via `/auth/telegram-login`. Inside the Telegram Mini App, auto-register via `initDataUnsafe.user`.
- Profile picture (`photo_url` from Telegram) is stored on the user row and shown in the TopBar.
- `x-telegram-id` header injected automatically in all API calls via `custom-fetch.ts`

## Structure

```text
artifacts-monorepo/
├── artifacts/
│   ├── api-server/         # Express API server
│   │   ├── src/routes/
│   │   │   ├── auth.ts     # Register, /me
│   │   │   ├── wallet.ts   # Balance, deposit, withdraw, referral
│   │   │   ├── game.ts     # Lobby, join, cards, state, claim-bingo
│   │   │   └── admin.ts    # Admin-only management
│   │   └── src/lib/
│   │       ├── bingo.ts    # Card generation, Bingo check logic
│   │       └── gameEngine.ts # Game state, timers, draw logic
│   └── panda-bingo/        # React + Vite frontend
│       └── src/
│           ├── pages/      # Home, Lobby, CardSelection, LiveGame, Wallet, History, Referral, Admin
│           └── components/ # AuthWrapper, TopBar, BingoCardGrid, DrawnBalls
├── lib/
│   ├── api-spec/           # OpenAPI spec + Orval codegen config
│   ├── api-client-react/   # Generated React Query hooks (+ custom-fetch with auth header injection)
│   ├── api-zod/            # Generated Zod schemas from OpenAPI
│   └── db/
│       └── src/schema/
│           ├── users.ts
│           ├── transactions.ts
│           ├── games.ts
│           ├── bingo_cards.ts
│           └── game_settings.ts
```

## Game Flow (stake-based rooms, 1-400 card pool)

1. User selects stake → POST /api/game/join?{stake}.
   - If a game is already active for that stake → response status="in_progress"; UI shows "Waiting for next round..." and polls GET /api/game/lobby?stake=X until the round ends.
   - Else status="joined" — user enters the waiting room for that stake.
2. GET /api/game/cards → returns the 1-400 card pool with availability + claimedBy info; user's own card includes the 5x5 grid.
3. User taps a number (1-400) → POST /api/game/select-cards { cardNumber } → claims that slot (lazy generation), deducts stake, starts 40s countdown on first claim.
4. Countdown holds at 0 if fewer than 2 players. When ≥2 players are in, game starts.
5. Drawing mode (game_settings.drawingMode):
   - "auto" → server draws every drawIntervalSeconds.
   - "manual" → admin must press POST /api/admin/draw-number from the Admin → Settings tab.
6. GET /api/game/state (polled) updates board; bingo auto-detected on each draw, or user calls POST /api/game/claim-bingo.
7. Winner credited, 5s pause, redirect to /select-cards.

## Admin (DB-stored token)

- Admin Telegram ID is stored in `game_settings.adminTelegramId` (default 7014351193).
- Admin → Settings tab edits: drawing mode, admin Telegram ID, min bet, house edge, draw interval, waiting time, jackpot.
- Admin → Settings also has a "Manual Number Draw" panel (`POST /admin/draw-number`) for when drawingMode = manual.

## Root Commands

- `pnpm run build` — runs typecheck first, then recursively runs build
- `pnpm run typecheck` — runs tsc --build --emitDeclarationOnly
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API client

## TypeScript & Composite Projects

Every package extends `tsconfig.base.json`. Root `tsconfig.json` is a solution file for libs only.

Production migrations are handled by Replit when publishing. In dev: `pnpm --filter @workspace/db run push`.
