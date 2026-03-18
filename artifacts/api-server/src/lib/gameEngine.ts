import { db, gamesTable, bingoCardsTable, usersTable, transactionsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { generateBingoCard, checkBingo, getNextNumber } from "./bingo.js";

interface GameTimer {
  gameId: number;
  interval: NodeJS.Timeout;
}

const activeTimers = new Map<number, GameTimer>();
const waitingRooms = new Map<number, { gameId: number; timeout: NodeJS.Timeout; countdown: number }>();

export async function getCurrentActiveGame() {
  return db.query.gamesTable.findFirst({
    where: eq(gamesTable.status, "active"),
  });
}

export async function getCurrentWaitingGame() {
  return db.query.gamesTable.findFirst({
    where: eq(gamesTable.status, "waiting"),
  });
}

export async function joinLobby(userId: number, stake: number): Promise<{ gameId: number; status: string }> {
  let game = await getCurrentWaitingGame();

  if (!game) {
    const [newGame] = await db.insert(gamesTable).values({
      stake: String(stake),
      status: "waiting",
      playerCount: 0,
      prizePool: "0",
      drawnNumbers: "[]",
      isActive: true,
    }).returning();
    game = newGame;
  }

  if (parseFloat(game.stake) !== stake) {
    const [newGame] = await db.insert(gamesTable).values({
      stake: String(stake),
      status: "waiting",
      playerCount: 0,
      prizePool: "0",
      drawnNumbers: "[]",
      isActive: true,
    }).returning();
    game = newGame;
  }

  await db.update(usersTable)
    .set({ currentGameId: game.id })
    .where(eq(usersTable.id, userId));

  return { gameId: game.id, status: "waiting" };
}

export async function startWaitingRoomCountdown(gameId: number, waitingSeconds: number) {
  if (waitingRooms.has(gameId)) return;

  let countdown = waitingSeconds;

  const tick = async () => {
    countdown--;
    if (countdown <= 0) {
      const room = waitingRooms.get(gameId);
      if (room) {
        clearInterval(room.timeout);
        waitingRooms.delete(gameId);
      }
      await startGame(gameId);
    } else {
      const room = waitingRooms.get(gameId);
      if (room) room.countdown = countdown;
    }
  };

  const timeout = setInterval(tick, 1000);
  waitingRooms.set(gameId, { gameId, timeout, countdown });
}

export function getWaitingRoomCountdown(gameId: number): number | null {
  const room = waitingRooms.get(gameId);
  return room ? room.countdown : null;
}

export async function startGame(gameId: number) {
  const game = await db.query.gamesTable.findFirst({
    where: eq(gamesTable.id, gameId),
  });
  if (!game || game.status !== "waiting") return;

  const cards = await db.query.bingoCardsTable.findMany({
    where: and(eq(bingoCardsTable.gameId, gameId), eq(bingoCardsTable.isSelected, true)),
  });

  if (cards.length === 0) return;

  const playerIds = [...new Set(cards.map(c => c.userId))];

  await db.update(gamesTable).set({
    status: "active",
    playerCount: playerIds.length,
    startedAt: new Date(),
  }).where(eq(gamesTable.id, gameId));

  startDrawingNumbers(gameId, 7);
}

export function startDrawingNumbers(gameId: number, intervalSeconds: number) {
  if (activeTimers.has(gameId)) return;

  const drawNumber = async () => {
    const game = await db.query.gamesTable.findFirst({
      where: eq(gamesTable.id, gameId),
    });
    if (!game || game.status !== "active") {
      const timer = activeTimers.get(gameId);
      if (timer) {
        clearInterval(timer.interval);
        activeTimers.delete(gameId);
      }
      return;
    }

    const drawnNumbers: number[] = JSON.parse(game.drawnNumbers || "[]");
    const nextNum = getNextNumber(drawnNumbers);

    if (nextNum === null) {
      const timer = activeTimers.get(gameId);
      if (timer) {
        clearInterval(timer.interval);
        activeTimers.delete(gameId);
      }
      await db.update(gamesTable).set({
        status: "finished",
        isActive: false,
        finishedAt: new Date(),
      }).where(eq(gamesTable.id, gameId));
      return;
    }

    drawnNumbers.push(nextNum);
    await db.update(gamesTable).set({
      drawnNumbers: JSON.stringify(drawnNumbers),
    }).where(eq(gamesTable.id, gameId));

    const selectedCards = await db.query.bingoCardsTable.findMany({
      where: and(eq(bingoCardsTable.gameId, gameId), eq(bingoCardsTable.isSelected, true)),
    });

    for (const card of selectedCards) {
      const grid = JSON.parse(card.numbers);
      if (checkBingo(grid, drawnNumbers)) {
        await declareWinner(gameId, card.userId, card.id);
        return;
      }
    }
  };

  const interval = setInterval(drawNumber, intervalSeconds * 1000);
  activeTimers.set(gameId, { gameId, interval });
}

export async function declareWinner(gameId: number, winnerId: number, winnerCardId: number) {
  const timer = activeTimers.get(gameId);
  if (timer) {
    clearInterval(timer.interval);
    activeTimers.delete(gameId);
  }

  const game = await db.query.gamesTable.findFirst({ where: eq(gamesTable.id, gameId) });
  if (!game) return;

  const prizePool = parseFloat(game.prizePool);
  const houseEdge = 0.2;
  const winnerPrize = prizePool * (1 - houseEdge);

  await db.update(gamesTable).set({
    status: "finished",
    isActive: false,
    winnerId,
    winnerCardId,
    winnerPrize: String(winnerPrize),
    finishedAt: new Date(),
  }).where(eq(gamesTable.id, gameId));

  const winner = await db.query.usersTable.findFirst({ where: eq(usersTable.id, winnerId) });
  if (winner) {
    const newBalance = parseFloat(winner.balance) + winnerPrize;
    await db.update(usersTable).set({
      balance: String(newBalance),
      currentGameId: null,
    }).where(eq(usersTable.id, winnerId));

    await db.insert(transactionsTable).values({
      userId: winnerId,
      type: "game_win",
      amount: String(winnerPrize),
      status: "approved",
      note: `Won game #${gameId}`,
    });
  }

  const cards = await db.query.bingoCardsTable.findMany({
    where: eq(bingoCardsTable.gameId, gameId),
  });

  const loserIds = [...new Set(cards.map(c => c.userId).filter(id => id !== winnerId))];
  for (const loserId of loserIds) {
    await db.update(usersTable).set({ currentGameId: null }).where(eq(usersTable.id, loserId));
  }
}

export async function generateCardsForGame(userId: number, gameId: number, count: number = 6) {
  const existing = await db.query.bingoCardsTable.findMany({
    where: and(eq(bingoCardsTable.userId, userId), eq(bingoCardsTable.gameId, gameId)),
  });
  if (existing.length > 0) return existing;

  const cards = [];
  for (let i = 0; i < count; i++) {
    const grid = generateBingoCard();
    const [card] = await db.insert(bingoCardsTable).values({
      userId,
      gameId,
      numbers: JSON.stringify(grid),
      isSelected: false,
      markedNumbers: "[]",
    }).returning();
    cards.push(card);
  }
  return cards;
}
