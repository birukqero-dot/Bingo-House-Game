import { Router } from "express";
import { db, usersTable, gamesTable, bingoCardsTable, transactionsTable, gameSettingsTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";
import {
  joinLobby,
  getCurrentWaitingGame,
  getCurrentActiveGame,
  generateCardsForGame,
  startWaitingRoomCountdown,
  getWaitingRoomCountdown,
  declareWinner,
  startGame,
} from "../lib/gameEngine.js";
import { checkBingo } from "../lib/bingo.js";

const router = Router();

async function getUserByTelegramId(telegramId: string) {
  return db.query.usersTable.findFirst({
    where: eq(usersTable.telegramId, telegramId),
  });
}

async function getSettings() {
  const s = await db.query.gameSettingsTable.findFirst();
  return s || {
    minBet: "10",
    houseEdgePercent: "20",
    drawIntervalSeconds: 7,
    waitingRoomSeconds: 40,
    jackpotPool: "4000",
  };
}

function formatCard(card: any) {
  return {
    cardId: card.id,
    numbers: JSON.parse(card.numbers),
  };
}

router.get("/lobby", async (req, res) => {
  const waitingGame = await getCurrentWaitingGame();
  const activeGame = await getCurrentActiveGame();

  const countdown = waitingGame ? getWaitingRoomCountdown(waitingGame.id) : null;

  const buildGameState = async (game: any) => {
    if (!game) return null;
    return {
      gameId: game.id,
      status: game.status,
      stake: parseFloat(game.stake),
      playerCount: game.playerCount,
      prizePool: parseFloat(game.prizePool),
      drawnNumbers: JSON.parse(game.drawnNumbers || "[]"),
      lastDrawnNumber: null,
      countdown: getWaitingRoomCountdown(game.id),
      winner: null,
    };
  };

  return res.json({
    activeGame: await buildGameState(activeGame || waitingGame),
    waitingPlayers: waitingGame ? waitingGame.playerCount : 0,
    countdown,
    stake: waitingGame ? parseFloat(waitingGame.stake) : null,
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
  if (!validStakes.includes(stake)) {
    return res.status(400).json({ error: "Invalid stake amount" });
  }

  const totalBalance = parseFloat(user.balance) + parseFloat(user.bonusBalance);
  if (totalBalance < stake) {
    return res.status(400).json({ error: "Insufficient balance" });
  }

  const result = await joinLobby(user.id, stake);
  const settings = await getSettings();

  const game = await db.query.gamesTable.findFirst({ where: eq(gamesTable.id, result.gameId) });
  if (game) {
    const newPlayerCount = game.playerCount + 1;
    await db.update(gamesTable).set({
      playerCount: newPlayerCount,
    }).where(eq(gamesTable.id, result.gameId));

    if (newPlayerCount >= 2) {
      startWaitingRoomCountdown(result.gameId, settings.waitingRoomSeconds);
    }
  }

  return res.json({
    success: true,
    gameId: result.gameId,
    message: "Joined lobby successfully",
  });
});

router.get("/cards", async (req, res) => {
  const telegramId = req.headers["x-telegram-id"] as string;
  if (!telegramId) return res.status(401).json({ error: "Unauthorized" });

  const user = await getUserByTelegramId(telegramId);
  if (!user) return res.status(404).json({ error: "User not found" });
  if (!user.currentGameId) return res.status(400).json({ error: "Not in a game" });

  const cards = await generateCardsForGame(user.id, user.currentGameId, 6);

  return res.json(cards.map(formatCard));
});

router.post("/select-cards", async (req, res) => {
  const telegramId = req.headers["x-telegram-id"] as string;
  if (!telegramId) return res.status(401).json({ error: "Unauthorized" });

  const user = await getUserByTelegramId(telegramId);
  if (!user) return res.status(404).json({ error: "User not found" });
  if (!user.currentGameId) return res.status(400).json({ error: "Not in a game" });

  const { cardIds } = req.body;
  if (!Array.isArray(cardIds) || cardIds.length < 1 || cardIds.length > 2) {
    return res.status(400).json({ error: "Select 1 or 2 cards" });
  }

  const game = await db.query.gamesTable.findFirst({ where: eq(gamesTable.id, user.currentGameId) });
  if (!game) return res.status(404).json({ error: "Game not found" });

  const stake = parseFloat(game.stake);
  const totalCost = stake * cardIds.length;
  const totalBalance = parseFloat(user.balance) + parseFloat(user.bonusBalance);

  if (totalBalance < totalCost) {
    return res.status(400).json({ error: `Insufficient balance. Need ${totalCost} ETB for ${cardIds.length} card(s)` });
  }

  for (const cardId of cardIds) {
    await db.update(bingoCardsTable).set({ isSelected: true })
      .where(and(
        eq(bingoCardsTable.id, cardId),
        eq(bingoCardsTable.userId, user.id),
        eq(bingoCardsTable.gameId, user.currentGameId)
      ));
  }

  let remaining = totalCost;
  const userBalance = parseFloat(user.balance);
  const userBonus = parseFloat(user.bonusBalance);

  let newBalance = userBalance;
  let newBonus = userBonus;

  if (userBalance >= remaining) {
    newBalance = userBalance - remaining;
    remaining = 0;
  } else {
    remaining -= userBalance;
    newBalance = 0;
    newBonus = userBonus - remaining;
  }

  await db.update(usersTable).set({
    balance: String(newBalance),
    bonusBalance: String(newBonus),
  }).where(eq(usersTable.id, user.id));

  const newPrizePool = parseFloat(game.prizePool) + totalCost;
  await db.update(gamesTable).set({
    prizePool: String(newPrizePool),
  }).where(eq(gamesTable.id, user.currentGameId));

  await db.insert(transactionsTable).values({
    userId: user.id,
    type: "game_stake",
    amount: String(totalCost),
    status: "approved",
    note: `Stake for game #${user.currentGameId} (${cardIds.length} card${cardIds.length > 1 ? "s" : ""})`,
  });

  const selectedCards = await db.query.bingoCardsTable.findMany({
    where: and(
      eq(bingoCardsTable.gameId, user.currentGameId),
      eq(bingoCardsTable.isSelected, true),
      eq(bingoCardsTable.userId, user.id)
    ),
  });

  return res.json({
    success: true,
    cards: selectedCards.map(formatCard),
    totalCost,
  });
});

router.get("/state", async (req, res) => {
  const telegramId = req.headers["x-telegram-id"] as string;
  if (!telegramId) return res.status(401).json({ error: "Unauthorized" });

  const user = await getUserByTelegramId(telegramId);
  if (!user) return res.status(404).json({ error: "User not found" });
  if (!user.currentGameId) {
    return res.status(404).json({ error: "No active game" });
  }

  const game = await db.query.gamesTable.findFirst({
    where: eq(gamesTable.id, user.currentGameId),
  });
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
        userId: winnerUser.id,
        username: winnerUser.username,
        firstName: winnerUser.firstName,
        cardId: game.winnerCardId,
        prize: parseFloat(game.winnerPrize || "0"),
      };
    }
  }

  return res.json({
    gameId: game.id,
    status: game.status,
    stake: parseFloat(game.stake),
    playerCount: game.playerCount,
    prizePool: parseFloat(game.prizePool),
    drawnNumbers,
    lastDrawnNumber,
    countdown: getWaitingRoomCountdown(game.id),
    winner,
    myCards: myCards.map(formatCard),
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

  const game = await db.query.gamesTable.findFirst({
    where: eq(gamesTable.id, user.currentGameId),
  });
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
  const hasBingo = checkBingo(grid, drawnNumbers);

  if (!hasBingo) {
    return res.json({ valid: false, message: "No valid bingo pattern yet", prize: null });
  }

  const prizePool = parseFloat(game.prizePool);
  const houseEdge = 0.2;
  const prize = prizePool * (1 - houseEdge);

  await declareWinner(user.currentGameId, user.id, cardId);

  return res.json({
    valid: true,
    message: `Bingo! You won ${prize.toFixed(2)} ETB!`,
    prize,
  });
});

router.get("/history", async (req, res) => {
  const telegramId = req.headers["x-telegram-id"] as string;
  if (!telegramId) return res.status(401).json({ error: "Unauthorized" });

  const games = await db.query.gamesTable.findMany({
    where: eq(gamesTable.status, "finished"),
    orderBy: [desc(gamesTable.finishedAt)],
    limit: 20,
  });

  const results = await Promise.all(games.map(async (game) => {
    let winner = null;
    if (game.winnerId && game.winnerCardId) {
      const winnerUser = await db.query.usersTable.findFirst({ where: eq(usersTable.id, game.winnerId) });
      if (winnerUser) {
        winner = {
          userId: winnerUser.id,
          username: winnerUser.username,
          firstName: winnerUser.firstName,
          cardId: game.winnerCardId,
          prize: parseFloat(game.winnerPrize || "0"),
        };
      }
    }
    return {
      gameId: game.id,
      stake: parseFloat(game.stake),
      playerCount: game.playerCount,
      prizePool: parseFloat(game.prizePool),
      winner,
      finishedAt: game.finishedAt?.toISOString() || "",
    };
  }));

  return res.json(results);
});

export default router;
