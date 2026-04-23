import { Router } from "express";
import { db, usersTable, gamesTable, bingoCardsTable, transactionsTable, gameSettingsTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";
import {
  joinLobby,
  getCurrentWaitingGame,
  getCurrentActiveGame,
  getActiveGameByStake,
  getWaitingGameByStake,
  getCardPool,
  claimCard,
  startWaitingRoomCountdown,
  getWaitingRoomCountdown,
  declareWinner,
  startGame,
  tryStartIfReady,
} from "../lib/gameEngine.js";
import { checkBingo, generateBingoCardSeeded } from "../lib/bingo.js";

const router = Router();

async function getUserByTelegramId(telegramId: string) {
  return db.query.usersTable.findFirst({ where: eq(usersTable.telegramId, telegramId) });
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

function formatCard(card: any) {
  return {
    cardId: card.id,
    cardNumber: card.cardNumber,
    numbers: JSON.parse(card.numbers),
  };
}

router.get("/lobby", async (req, res) => {
  const stakeQ = req.query.stake;
  const stake = stakeQ ? parseFloat(String(stakeQ)) : null;

  if (stake !== null) {
    // Per-stake state
    const activeGame = await getActiveGameByStake(stake);
    const waitingGame = await getWaitingGameByStake(stake);
    const game = waitingGame || activeGame;

    return res.json({
      stake,
      activeGame: game ? {
        gameId: game.id,
        status: game.status,
        stake: parseFloat(game.stake),
        playerCount: game.playerCount,
        prizePool: parseFloat(game.prizePool),
        drawnNumbers: JSON.parse(game.drawnNumbers || "[]"),
        lastDrawnNumber: null,
        countdown: getWaitingRoomCountdown(game.id),
        winner: null,
      } : null,
      waitingPlayers: waitingGame?.playerCount ?? 0,
      countdown: waitingGame ? getWaitingRoomCountdown(waitingGame.id) : null,
      gameInProgress: !!activeGame,
    });
  }

  // Legacy: no stake — return any waiting/active game
  const waitingGame = await getCurrentWaitingGame();
  const activeGame = await getCurrentActiveGame();
  const game = waitingGame || activeGame;
  return res.json({
    stake: game ? parseFloat(game.stake) : null,
    activeGame: game ? {
      gameId: game.id,
      status: game.status,
      stake: parseFloat(game.stake),
      playerCount: game.playerCount,
      prizePool: parseFloat(game.prizePool),
      drawnNumbers: JSON.parse(game.drawnNumbers || "[]"),
      lastDrawnNumber: null,
      countdown: getWaitingRoomCountdown(game.id),
      winner: null,
    } : null,
    waitingPlayers: waitingGame?.playerCount ?? 0,
    countdown: waitingGame ? getWaitingRoomCountdown(waitingGame.id) : null,
    gameInProgress: !!activeGame,
  });
});

router.post("/join", async (req, res) => {
  const telegramId = req.headers["x-telegram-id"] as string;
  if (!telegramId) return res.status(401).json({ error: "Unauthorized" });

  const user = await getUserByTelegramId(telegramId);
  if (!user) return res.status(404).json({ error: "User not found" });
  if (user.isBlocked) return res.status(403).json({ error: "Account is blocked" });

  const { stake } = req.body;
  const validStakes = [10, 20, 30, 50];
  if (!validStakes.includes(stake)) return res.status(400).json({ error: "Invalid stake amount" });

  const totalBalance = parseFloat(user.balance) + parseFloat(user.bonusBalance);
  if (totalBalance < stake) return res.status(400).json({ error: "Insufficient balance" });

  const result = await joinLobby(user.id, stake);

  return res.json({
    success: true,
    gameId: result.gameId,
    status: result.status, // "joined" or "in_progress"
    message: result.status === "in_progress"
      ? "A game is already in progress for this stake. Waiting for next round..."
      : "Joined lobby successfully",
  });
});

/**
 * Returns the full pool of 400 cards for the user's current game,
 * with claim status and the user's own card numbers visible.
 */
/**
 * Preview the deterministic 5x5 grid for a given card slot (1-400) WITHOUT claiming it.
 * The same grid will be assigned if the player goes on to claim that slot.
 */
router.get("/preview-card", async (req, res) => {
  const cardNumber = parseInt(String(req.query.cardNumber || ""), 10);
  if (!Number.isFinite(cardNumber) || cardNumber < 1 || cardNumber > 400) {
    return res.status(400).json({ error: "cardNumber must be between 1 and 400" });
  }
  const grid = generateBingoCardSeeded(cardNumber);
  return res.json({ cardNumber, numbers: grid });
});

router.get("/cards", async (req, res) => {
  const telegramId = req.headers["x-telegram-id"] as string;
  if (!telegramId) return res.status(401).json({ error: "Unauthorized" });

  const user = await getUserByTelegramId(telegramId);
  if (!user) return res.status(404).json({ error: "User not found" });
  if (!user.currentGameId) return res.status(400).json({ error: "Not in a game" });

  const pool = await getCardPool(user.currentGameId, user.id);
  return res.json(pool);
});

/**
 * Claims a single card by cardNumber (1-400). Deducts cost and starts the countdown.
 */
router.post("/select-cards", async (req, res) => {
  const telegramId = req.headers["x-telegram-id"] as string;
  if (!telegramId) return res.status(401).json({ error: "Unauthorized" });

  const user = await getUserByTelegramId(telegramId);
  if (!user) return res.status(404).json({ error: "User not found" });
  if (!user.currentGameId) return res.status(400).json({ error: "Not in a game" });

  const { cardNumber, cardIds } = req.body;
  // Backwards compat: if old client sends cardIds, treat first as a request for that ID
  // Otherwise expect cardNumber (single 1-400 slot)
  let pickNumber: number | null = null;
  if (typeof cardNumber === "number") pickNumber = cardNumber;
  if (!pickNumber && Array.isArray(cardIds) && cardIds.length > 0) pickNumber = cardIds[0];

  if (!pickNumber || pickNumber < 1 || pickNumber > 400) {
    return res.status(400).json({ error: "Invalid card number (1-400)" });
  }

  const game = await db.query.gamesTable.findFirst({ where: eq(gamesTable.id, user.currentGameId) });
  if (!game) return res.status(404).json({ error: "Game not found" });
  if (game.status !== "waiting") return res.status(400).json({ error: "Cannot pick cards — game is not in selection phase" });

  const stake = parseFloat(game.stake);
  const totalBalance = parseFloat(user.balance) + parseFloat(user.bonusBalance);
  if (totalBalance < stake) return res.status(400).json({ error: `Insufficient balance. Need ${stake} ETB` });

  // Atomic claim
  let claimedCard;
  try {
    claimedCard = await claimCard(user.id, user.currentGameId, pickNumber);
  } catch (err: any) {
    return res.status(400).json({ error: err.message || "Could not claim card" });
  }

  // Deduct cost from balance/bonus
  const userBalance = parseFloat(user.balance);
  const userBonus = parseFloat(user.bonusBalance);
  let newBalance = userBalance, newBonus = userBonus;
  let remaining = stake;
  if (userBalance >= remaining) {
    newBalance = userBalance - remaining;
  } else {
    remaining -= userBalance;
    newBalance = 0;
    newBonus = userBonus - remaining;
  }
  await db.update(usersTable).set({
    balance: String(newBalance), bonusBalance: String(newBonus),
  }).where(eq(usersTable.id, user.id));

  // Update game prize pool & player count
  const allCards = await db.query.bingoCardsTable.findMany({
    where: and(eq(bingoCardsTable.gameId, game.id), eq(bingoCardsTable.isSelected, true)),
  });
  const playerCount = new Set(allCards.map((c: any) => c.userId).filter((x: any) => x !== null)).size;
  const newPrizePool = parseFloat(game.prizePool) + stake;
  await db.update(gamesTable).set({
    prizePool: String(newPrizePool),
    playerCount,
  }).where(eq(gamesTable.id, game.id));

  await db.insert(transactionsTable).values({
    userId: user.id, type: "game_stake",
    amount: String(stake), status: "approved",
    note: `Stake for game #${game.id} (card #${pickNumber})`,
  });

  // Start the 40-second countdown on first claim of this game
  const settings = await getSettings();
  const currentCountdown = getWaitingRoomCountdown(game.id);
  if (currentCountdown === null) {
    startWaitingRoomCountdown(game.id, settings.waitingRoomSeconds);
  }

  // If countdown was already at 0 waiting for a 2nd player, try start now
  await tryStartIfReady(game.id);

  return res.json({
    success: true,
    cards: [formatCard(claimedCard)],
    totalCost: stake,
  });
});

router.get("/state", async (req, res) => {
  const telegramId = req.headers["x-telegram-id"] as string;
  if (!telegramId) return res.status(401).json({ error: "Unauthorized" });

  const user = await getUserByTelegramId(telegramId);
  if (!user) return res.status(404).json({ error: "User not found" });
  if (!user.currentGameId) return res.status(404).json({ error: "No active game" });

  const game = await db.query.gamesTable.findFirst({ where: eq(gamesTable.id, user.currentGameId) });
  if (!game) return res.status(404).json({ error: "Game not found" });

  const drawnNumbers: number[] = JSON.parse(game.drawnNumbers || "[]");
  const lastDrawnNumber = drawnNumbers.length > 0 ? drawnNumbers[drawnNumbers.length - 1] : null;

  const myCards = await db.query.bingoCardsTable.findMany({
    where: and(
      eq(bingoCardsTable.userId, user.id),
      eq(bingoCardsTable.gameId, game.id),
      eq(bingoCardsTable.isSelected, true)
    ),
  });

  let winner = null;
  if (game.winnerId && game.winnerCardId) {
    const winnerUser = await db.query.usersTable.findFirst({ where: eq(usersTable.id, game.winnerId) });
    if (winnerUser) {
      winner = {
        userId: winnerUser.id, username: winnerUser.username,
        firstName: winnerUser.firstName, cardId: game.winnerCardId,
        prize: parseFloat(game.winnerPrize || "0"),
      };
    }
  }

  return res.json({
    gameId: game.id, status: game.status,
    stake: parseFloat(game.stake), playerCount: game.playerCount,
    prizePool: parseFloat(game.prizePool),
    drawnNumbers, lastDrawnNumber,
    countdown: getWaitingRoomCountdown(game.id),
    winner, myCards: myCards.map(formatCard),
  });
});

router.post("/claim-bingo", async (req, res) => {
  const telegramId = req.headers["x-telegram-id"] as string;
  if (!telegramId) return res.status(401).json({ error: "Unauthorized" });

  const user = await getUserByTelegramId(telegramId);
  if (!user) return res.status(404).json({ error: "User not found" });
  if (!user.currentGameId) return res.status(400).json({ error: "Not in a game" });

  const { cardId } = req.body;
  if (!cardId) return res.status(400).json({ error: "Card ID required" });

  const game = await db.query.gamesTable.findFirst({ where: eq(gamesTable.id, user.currentGameId) });
  if (!game || game.status !== "active") {
    return res.json({ valid: false, message: "Game is not active", prize: null });
  }

  const card = await db.query.bingoCardsTable.findFirst({
    where: and(
      eq(bingoCardsTable.id, cardId),
      eq(bingoCardsTable.userId, user.id),
      eq(bingoCardsTable.gameId, user.currentGameId)
    ),
  });
  if (!card) return res.status(404).json({ error: "Card not found" });

  const drawnNumbers: number[] = JSON.parse(game.drawnNumbers || "[]");
  const grid = JSON.parse(card.numbers);
  if (!checkBingo(grid, drawnNumbers)) {
    return res.json({ valid: false, message: "No valid bingo pattern yet", prize: null });
  }

  const settings = await getSettings();
  const houseEdge = parseFloat(String(settings.houseEdgePercent)) / 100;
  const prize = parseFloat(game.prizePool) * (1 - houseEdge);

  await declareWinner(user.currentGameId, user.id, cardId);

  return res.json({ valid: true, message: `Bingo! You won ${prize.toFixed(2)} ETB!`, prize });
});

router.get("/history", async (req, res) => {
  const telegramId = req.headers["x-telegram-id"] as string;
  if (!telegramId) return res.status(401).json({ error: "Unauthorized" });

  const games = await db.query.gamesTable.findMany({
    where: eq(gamesTable.status, "finished"),
    orderBy: [desc(gamesTable.finishedAt)],
    limit: 20,
  });

  const results = await Promise.all(games.map(async (game: any) => {
    let winner = null;
    if (game.winnerId && game.winnerCardId) {
      const winnerUser = await db.query.usersTable.findFirst({ where: eq(usersTable.id, game.winnerId) });
      if (winnerUser) {
        winner = {
          userId: winnerUser.id, username: winnerUser.username,
          firstName: winnerUser.firstName, cardId: game.winnerCardId,
          prize: parseFloat(game.winnerPrize || "0"),
        };
      }
    }
    return {
      gameId: game.id, stake: parseFloat(game.stake),
      playerCount: game.playerCount, prizePool: parseFloat(game.prizePool),
      winner, finishedAt: game.finishedAt?.toISOString() || "",
    };
  }));

  return res.json(results);
});

export default router;
