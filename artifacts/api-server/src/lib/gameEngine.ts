import { db, gamesTable, bingoCardsTable, usersTable, transactionsTable, gameSettingsTable } from "@workspace/db";
import { eq, and, isNull } from "drizzle-orm";
import { generateBingoCardSeeded, checkBingo, getNextNumber } from "./bingo.js";

interface GameTimer {
  gameId: number;
  interval: NodeJS.Timeout;
}

const activeTimers = new Map<number, GameTimer>();
const waitingRooms = new Map<number, { gameId: number; timeout: NodeJS.Timeout; countdown: number }>();

export const CARD_POOL_SIZE = 400;

export async function getCurrentActiveGame() {
  return db.query.gamesTable.findFirst({ where: eq(gamesTable.status, "active") });
}

export async function getCurrentWaitingGame() {
  return db.query.gamesTable.findFirst({ where: eq(gamesTable.status, "waiting") });
}

export async function getActiveGameByStake(stake: number) {
  const games = await db.query.gamesTable.findMany({ where: eq(gamesTable.status, "active") });
  return games.find(g => parseFloat(g.stake) === stake) || null;
}

export async function getWaitingGameByStake(stake: number) {
  const games = await db.query.gamesTable.findMany({ where: eq(gamesTable.status, "waiting") });
  return games.find(g => parseFloat(g.stake) === stake) || null;
}

async function getSettings() {
  const s = await db.query.gameSettingsTable.findFirst();
  return s || {
    minBet: "10", houseEdgePercent: "20",
    drawIntervalSeconds: 7, waitingRoomSeconds: 40,
    jackpotPool: "4000", drawingMode: "auto",
    adminTelegramId: "7014351193",
  } as any;
}

/**
 * Joins a player to the waiting lobby for the given stake.
 * Returns { gameId, status } where status is:
 *   - "joined": user is in the waiting game (can pick cards)
 *   - "in_progress": active game exists for this stake; user must wait
 */
export async function joinLobby(userId: number, stake: number): Promise<{ gameId: number | null; status: string }> {
  // If a game is currently active for this stake, block new entry
  const activeGame = await getActiveGameByStake(stake);
  if (activeGame) {
    return { gameId: activeGame.id, status: "in_progress" };
  }

  // Look for existing waiting room of this stake
  let game = await getWaitingGameByStake(stake);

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

  await db.update(usersTable)
    .set({ currentGameId: game.id })
    .where(eq(usersTable.id, userId));

  return { gameId: game.id, status: "joined" };
}

/**
 * Lists card pool slots for a game (1..400). Slots already claimed include claimed-by info.
 * Cards are lazily generated on claim — slots not yet claimed are returned as `available: true` with no grid.
 */
export async function getCardPool(gameId: number, requestingUserId: number) {
  const claimed = await db.query.bingoCardsTable.findMany({
    where: eq(bingoCardsTable.gameId, gameId),
  });

  const claimedMap = new Map<number, typeof claimed[number]>();
  for (const c of claimed) claimedMap.set(c.cardNumber, c);

  const userIds = [...new Set(claimed.map(c => c.userId).filter((x): x is number => x !== null))];
  const users = userIds.length > 0
    ? await db.query.usersTable.findMany({ where: (u, { inArray }) => inArray(u.id, userIds) })
    : [];
  const userMap = new Map(users.map(u => [u.id, u]));

  const result = [];
  for (let n = 1; n <= CARD_POOL_SIZE; n++) {
    const c = claimedMap.get(n);
    if (c) {
      const owner = c.userId ? userMap.get(c.userId) : null;
      const isMine = c.userId === requestingUserId;
      result.push({
        cardNumber: n,
        available: false,
        claimedBy: owner ? { userId: owner.id, firstName: owner.firstName } : null,
        isMine,
        cardId: isMine ? c.id : null,
        numbers: isMine ? JSON.parse(c.numbers) : null,
      });
    } else {
      result.push({
        cardNumber: n,
        available: true,
        claimedBy: null,
        isMine: false,
        cardId: null,
        numbers: null,
      });
    }
  }
  return result;
}

/**
 * Claims a card (slot 1..400) for a user in a given game. Lazy-generates the card grid.
 * Returns the claimed card row, or throws if already taken / invalid.
 */
export async function claimCard(userId: number, gameId: number, cardNumber: number) {
  if (cardNumber < 1 || cardNumber > CARD_POOL_SIZE) {
    throw new Error(`Card number must be between 1 and ${CARD_POOL_SIZE}`);
  }

  // Ensure the user doesn't already own a card in this game
  const existingMine = await db.query.bingoCardsTable.findFirst({
    where: and(
      eq(bingoCardsTable.gameId, gameId),
      eq(bingoCardsTable.userId, userId)
    ),
  });
  if (existingMine) {
    throw new Error("You have already claimed a card in this game");
  }

  // Check slot availability
  const existingSlot = await db.query.bingoCardsTable.findFirst({
    where: and(
      eq(bingoCardsTable.gameId, gameId),
      eq(bingoCardsTable.cardNumber, cardNumber)
    ),
  });
  if (existingSlot) {
    throw new Error(`Card #${cardNumber} is already taken`);
  }

  // Deterministic by cardNumber so the user's preview matches the claimed card exactly.
  const grid = generateBingoCardSeeded(cardNumber);
  try {
    const [card] = await db.insert(bingoCardsTable).values({
      userId,
      gameId,
      cardNumber,
      numbers: JSON.stringify(grid),
      isSelected: true,
      markedNumbers: "[]",
    }).returning();
    return card;
  } catch (err: any) {
    // Likely unique constraint violation (race)
    throw new Error(`Card #${cardNumber} was just taken by another player`);
  }
}

export async function startWaitingRoomCountdown(gameId: number, waitingSeconds: number) {
  if (waitingRooms.has(gameId)) return;
  let countdown = waitingSeconds;

  const tick = async () => {
    countdown--;
    const room = waitingRooms.get(gameId);
    if (room) room.countdown = Math.max(0, countdown);

    if (countdown <= 0) {
      // At zero — check if we have ≥ 2 players. If yes, start. Else, keep waiting and reset countdown.
      const claimed = await db.query.bingoCardsTable.findMany({
        where: and(eq(bingoCardsTable.gameId, gameId), eq(bingoCardsTable.isSelected, true)),
      });
      const playerIds = new Set(claimed.map(c => c.userId).filter(x => x !== null));

      if (playerIds.size >= 2) {
        if (room) {
          clearInterval(room.timeout);
          waitingRooms.delete(gameId);
        }
        await startGame(gameId);
      } else {
        // Hold at 0; the room shows "Waiting for second player..." until another joins
        countdown = 0;
        if (room) room.countdown = 0;
      }
    }
  };

  const timeout = setInterval(tick, 1000);
  waitingRooms.set(gameId, { gameId, timeout, countdown });
}

export function getWaitingRoomCountdown(gameId: number): number | null {
  const room = waitingRooms.get(gameId);
  return room ? room.countdown : null;
}

/**
 * Triggered after countdown OR when 2nd player joins after countdown=0.
 * Should be called externally (from select-cards endpoint) to recheck after countdown stalled.
 */
export async function tryStartIfReady(gameId: number) {
  const room = waitingRooms.get(gameId);
  // Only auto-restart if countdown stalled at 0
  if (!room || room.countdown > 0) return;

  const claimed = await db.query.bingoCardsTable.findMany({
    where: and(eq(bingoCardsTable.gameId, gameId), eq(bingoCardsTable.isSelected, true)),
  });
  const playerIds = new Set(claimed.map(c => c.userId).filter(x => x !== null));
  if (playerIds.size >= 2) {
    clearInterval(room.timeout);
    waitingRooms.delete(gameId);
    await startGame(gameId);
  }
}

export async function startGame(gameId: number) {
  const game = await db.query.gamesTable.findFirst({ where: eq(gamesTable.id, gameId) });
  if (!game || game.status !== "waiting") return;

  const cards = await db.query.bingoCardsTable.findMany({
    where: and(eq(bingoCardsTable.gameId, gameId), eq(bingoCardsTable.isSelected, true)),
  });
  if (cards.length === 0) return;

  const playerIds = [...new Set(cards.map(c => c.userId).filter(x => x !== null))];
  if (playerIds.length < 2) return;

  await db.update(gamesTable).set({
    status: "active",
    playerCount: playerIds.length,
    startedAt: new Date(),
  }).where(eq(gamesTable.id, gameId));

  const settings = await getSettings();
  if (settings.drawingMode === "auto") {
    startDrawingNumbers(gameId, settings.drawIntervalSeconds);
  }
  // In manual mode, admin must call drawNextNumber()
}

export function startDrawingNumbers(gameId: number, intervalSeconds: number) {
  if (activeTimers.has(gameId)) return;

  const drawTick = async () => {
    const result = await drawNextNumber(gameId);
    if (!result.continued) {
      const timer = activeTimers.get(gameId);
      if (timer) {
        clearInterval(timer.interval);
        activeTimers.delete(gameId);
      }
    }
  };

  const interval = setInterval(drawTick, intervalSeconds * 1000);
  activeTimers.set(gameId, { gameId, interval });
}

export function stopDrawingNumbers(gameId: number) {
  const timer = activeTimers.get(gameId);
  if (timer) {
    clearInterval(timer.interval);
    activeTimers.delete(gameId);
  }
}

/**
 * Draws a single number for the given game. Used by both auto and manual modes.
 * Returns { drawn: number|null, continued: boolean, winner?: ... }
 */
export async function drawNextNumber(gameId: number): Promise<{ drawn: number | null; continued: boolean }> {
  const game = await db.query.gamesTable.findFirst({ where: eq(gamesTable.id, gameId) });
  if (!game || game.status !== "active") return { drawn: null, continued: false };

  const drawnNumbers: number[] = JSON.parse(game.drawnNumbers || "[]");
  const nextNum = getNextNumber(drawnNumbers);

  if (nextNum === null) {
    await db.update(gamesTable).set({
      status: "finished", isActive: false, finishedAt: new Date(),
    }).where(eq(gamesTable.id, gameId));
    return { drawn: null, continued: false };
  }

  drawnNumbers.push(nextNum);
  await db.update(gamesTable).set({ drawnNumbers: JSON.stringify(drawnNumbers) }).where(eq(gamesTable.id, gameId));

  // Check for auto-bingo
  const selectedCards = await db.query.bingoCardsTable.findMany({
    where: and(eq(bingoCardsTable.gameId, gameId), eq(bingoCardsTable.isSelected, true)),
  });
  for (const card of selectedCards) {
    const grid = JSON.parse(card.numbers);
    if (checkBingo(grid, drawnNumbers) && card.userId) {
      await declareWinner(gameId, card.userId, card.id);
      return { drawn: nextNum, continued: false };
    }
  }

  return { drawn: nextNum, continued: true };
}

export async function declareWinner(gameId: number, winnerId: number, winnerCardId: number) {
  stopDrawingNumbers(gameId);

  const game = await db.query.gamesTable.findFirst({ where: eq(gamesTable.id, gameId) });
  if (!game) return;

  const settings = await getSettings();
  const houseEdge = parseFloat(String(settings.houseEdgePercent)) / 100;
  const prizePool = parseFloat(game.prizePool);
  const winnerPrize = prizePool * (1 - houseEdge);

  await db.update(gamesTable).set({
    status: "finished", isActive: false,
    winnerId, winnerCardId,
    winnerPrize: String(winnerPrize),
    finishedAt: new Date(),
  }).where(eq(gamesTable.id, gameId));

  const winner = await db.query.usersTable.findFirst({ where: eq(usersTable.id, winnerId) });
  if (winner) {
    const newBalance = parseFloat(winner.balance) + winnerPrize;
    await db.update(usersTable).set({
      balance: String(newBalance), currentGameId: null,
    }).where(eq(usersTable.id, winnerId));

    await db.insert(transactionsTable).values({
      userId: winnerId, type: "game_win",
      amount: String(winnerPrize), status: "approved",
      note: `Won game #${gameId}`,
    });
  }

  const cards = await db.query.bingoCardsTable.findMany({ where: eq(bingoCardsTable.gameId, gameId) });
  const loserIds = [...new Set(cards.map(c => c.userId).filter((id): id is number => id !== null && id !== winnerId))];
  for (const loserId of loserIds) {
    await db.update(usersTable).set({ currentGameId: null }).where(eq(usersTable.id, loserId));
  }
}

// Legacy compatibility - some routes still call this. Return claimed cards for a user.
export async function generateCardsForGame(userId: number, gameId: number, _count: number = 6) {
  return db.query.bingoCardsTable.findMany({
    where: and(eq(bingoCardsTable.userId, userId), eq(bingoCardsTable.gameId, gameId)),
  });
}
