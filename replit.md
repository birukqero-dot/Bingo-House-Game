# Workspace

## Overview

**Panda Bingo** - A Telegram Mini App for playing multiplayer Bingo with Ethiopian Birr (ETB). 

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

## Panda Bingo Features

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
- Telegram ID stored in `localStorage` as `panda_bingo_telegram_id`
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

## Game Flow

1. User selects stake → POST /api/game/join → enters waiting room
2. Waiting room countdown (40s) starts when ≥2 players join
3. GET /api/game/cards → shows 6 bingo cards
4. User selects 1-2 cards → POST /api/game/select-cards (deducts stake × numCards)
5. Game starts → numbers drawn every 7 seconds
6. GET /api/game/state (polled every 2s) updates the UI
7. When Bingo detected → POST /api/game/claim-bingo
8. Winner announced, 5s pause, then redirect to lobby

## Root Commands

- `pnpm run build` — runs typecheck first, then recursively runs build
- `pnpm run typecheck` — runs tsc --build --emitDeclarationOnly
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API client

## TypeScript & Composite Projects

Every package extends `tsconfig.base.json`. Root `tsconfig.json` is a solution file for libs only.

Production migrations are handled by Replit when publishing. In dev: `pnpm --filter @workspace/db run push`.
