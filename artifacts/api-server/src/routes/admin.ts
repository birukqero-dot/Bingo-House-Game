import { Router } from "express";
import { db, usersTable, transactionsTable, gamesTable, gameSettingsTable } from "@workspace/db";
import { eq, desc } from "drizzle-orm";
import { startGame, generateCardsForGame, startDrawingNumbers } from "../lib/gameEngine.js";

const router = Router();

const ADMIN_TELEGRAM_ID = "7014351193";

async function requireAdmin(req: any, res: any): Promise<boolean> {
  const telegramId = req.headers["x-telegram-id"] as string;
  if (!telegramId) {
    res.status(401).json({ error: "Unauthorized" });
    return false;
  }
  if (telegramId !== ADMIN_TELEGRAM_ID) {
    res.status(403).json({ error: "Admin access required" });
    return false;
  }
  return true;
}

router.get("/users", async (req, res) => {
  if (!await requireAdmin(req, res)) return;

  const users = await db.query.usersTable.findMany({
    orderBy: [desc(usersTable.createdAt)],
  });

  return res.json(users.map(u => ({
    id: u.id,
    telegramId: u.telegramId,
    firstName: u.firstName,
    username: u.username,
    balance: parseFloat(u.balance),
    bonusBalance: parseFloat(u.bonusBalance),
    totalDeposited: parseFloat(u.totalDeposited),
    isBlocked: u.isBlocked,
    isAdmin: u.isAdmin,
    createdAt: u.createdAt.toISOString(),
  })));
});

router.get("/transactions", async (req, res) => {
  if (!await requireAdmin(req, res)) return;

  const txs = await db.query.transactionsTable.findMany({
    orderBy: [desc(transactionsTable.createdAt)],
    limit: 100,
  });

  return res.json(txs.map(tx => ({
    id: tx.id,
    userId: tx.userId,
    type: tx.type,
    amount: parseFloat(tx.amount),
    method: tx.method,
    status: tx.status,
    referenceNumber: tx.referenceNumber,
    phoneNumber: tx.phoneNumber,
    note: tx.note,
    createdAt: tx.createdAt.toISOString(),
  })));
});

router.post("/approve-transaction", async (req, res) => {
  if (!await requireAdmin(req, res)) return;

  const { transactionId, action, note } = req.body;
  if (!transactionId || !["approve", "reject"].includes(action)) {
    return res.status(400).json({ error: "Invalid request" });
  }

  const tx = await db.query.transactionsTable.findFirst({
    where: eq(transactionsTable.id, transactionId),
  });
  if (!tx) return res.status(404).json({ error: "Transaction not found" });
  if (tx.status !== "pending") return res.status(400).json({ error: "Transaction already processed" });

  if (action === "approve") {
    const user = await db.query.usersTable.findFirst({ where: eq(usersTable.id, tx.userId) });
    if (!user) return res.status(404).json({ error: "User not found" });

    if (tx.type === "deposit") {
      const newBalance = parseFloat(user.balance) + parseFloat(tx.amount);
      const newTotalDeposited = parseFloat(user.totalDeposited) + parseFloat(tx.amount);
      await db.update(usersTable).set({
        balance: String(newBalance),
        totalDeposited: String(newTotalDeposited),
      }).where(eq(usersTable.id, user.id));
    } else if (tx.type === "withdrawal") {
      const amount = parseFloat(tx.amount);
      const userBalance = parseFloat(user.balance);
      const userBonus = parseFloat(user.bonusBalance);
      let newBalance = userBalance;
      let newBonus = userBonus;

      if (userBalance >= amount) {
        newBalance = userBalance - amount;
      } else {
        const fromBonus = amount - userBalance;
        newBalance = 0;
        newBonus = userBonus - fromBonus;
      }

      await db.update(usersTable).set({
        balance: String(Math.max(0, newBalance)),
        bonusBalance: String(Math.max(0, newBonus)),
      }).where(eq(usersTable.id, user.id));
    }

    await db.update(transactionsTable).set({ status: "approved", note: note || tx.note }).where(eq(transactionsTable.id, transactionId));
  } else {
    await db.update(transactionsTable).set({ status: "rejected", note: note || "Rejected by admin" }).where(eq(transactionsTable.id, transactionId));
  }

  const updated = await db.query.transactionsTable.findFirst({ where: eq(transactionsTable.id, transactionId) });
  return res.json({
    id: updated!.id,
    userId: updated!.userId,
    type: updated!.type,
    amount: parseFloat(updated!.amount),
    method: updated!.method,
    status: updated!.status,
    referenceNumber: updated!.referenceNumber,
    phoneNumber: updated!.phoneNumber,
    note: updated!.note,
    createdAt: updated!.createdAt.toISOString(),
  });
});

router.post("/adjust-balance", async (req, res) => {
  if (!await requireAdmin(req, res)) return;

  const { userId, amount, note } = req.body;
  if (!userId || amount === undefined) return res.status(400).json({ error: "userId and amount required" });

  const user = await db.query.usersTable.findFirst({ where: eq(usersTable.id, userId) });
  if (!user) return res.status(404).json({ error: "User not found" });

  const newBalance = Math.max(0, parseFloat(user.balance) + amount);
  await db.update(usersTable).set({ balance: String(newBalance) }).where(eq(usersTable.id, userId));

  await db.insert(transactionsTable).values({
    userId,
    type: "bonus",
    amount: String(Math.abs(amount)),
    status: "approved",
    note: note || `Admin balance adjustment: ${amount > 0 ? "+" : ""}${amount}`,
  });

  const updated = await db.query.usersTable.findFirst({ where: eq(usersTable.id, userId) });
  return res.json({
    id: updated!.id,
    telegramId: updated!.telegramId,
    firstName: updated!.firstName,
    lastName: updated!.lastName,
    username: updated!.username,
    balance: parseFloat(updated!.balance),
    bonusBalance: parseFloat(updated!.bonusBalance),
    totalDeposited: parseFloat(updated!.totalDeposited),
    referralCode: updated!.referralCode,
    isBlocked: updated!.isBlocked,
    isAdmin: updated!.isAdmin,
    currentGameId: updated!.currentGameId,
    createdAt: updated!.createdAt.toISOString(),
  });
});

router.post("/broadcast", async (req, res) => {
  if (!await requireAdmin(req, res)) return;

  const { message } = req.body;
  if (!message) return res.status(400).json({ error: "Message required" });

  const users = await db.query.usersTable.findMany();
  console.log(`[Broadcast] Sending to ${users.length} users: ${message}`);

  return res.json({ sent: users.length, failed: 0 });
});

router.get("/game-settings", async (req, res) => {
  if (!await requireAdmin(req, res)) return;

  const settings = await db.query.gameSettingsTable.findFirst();
  if (!settings) {
    const [s] = await db.insert(gameSettingsTable).values({
      minBet: "10",
      houseEdgePercent: "20",
      drawIntervalSeconds: 7,
      waitingRoomSeconds: 40,
      jackpotPool: "4000",
    }).returning();
    return res.json({
      minBet: parseFloat(s.minBet),
      houseEdgePercent: parseFloat(s.houseEdgePercent),
      drawIntervalSeconds: s.drawIntervalSeconds,
      waitingRoomSeconds: s.waitingRoomSeconds,
      jackpotPool: parseFloat(s.jackpotPool),
    });
  }

  return res.json({
    minBet: parseFloat(settings.minBet),
    houseEdgePercent: parseFloat(settings.houseEdgePercent),
    drawIntervalSeconds: settings.drawIntervalSeconds,
    waitingRoomSeconds: settings.waitingRoomSeconds,
    jackpotPool: parseFloat(settings.jackpotPool),
  });
});

router.post("/game-settings", async (req, res) => {
  if (!await requireAdmin(req, res)) return;

  const { minBet, houseEdgePercent, drawIntervalSeconds, waitingRoomSeconds, jackpotPool } = req.body;

  const existing = await db.query.gameSettingsTable.findFirst();
  if (existing) {
    await db.update(gameSettingsTable).set({
      minBet: String(minBet),
      houseEdgePercent: String(houseEdgePercent),
      drawIntervalSeconds,
      waitingRoomSeconds,
      jackpotPool: String(jackpotPool),
      updatedAt: new Date(),
    }).where(eq(gameSettingsTable.id, existing.id));
  } else {
    await db.insert(gameSettingsTable).values({
      minBet: String(minBet),
      houseEdgePercent: String(houseEdgePercent),
      drawIntervalSeconds,
      waitingRoomSeconds,
      jackpotPool: String(jackpotPool),
    });
  }

  return res.json({ minBet, houseEdgePercent, drawIntervalSeconds, waitingRoomSeconds, jackpotPool });
});

router.post("/start-game", async (req, res) => {
  if (!await requireAdmin(req, res)) return;

  const waitingGame = await db.query.gamesTable.findFirst({
    where: eq(gamesTable.status, "waiting"),
  });

  if (!waitingGame) {
    return res.status(400).json({ error: "No waiting game to start" });
  }

  await startGame(waitingGame.id);

  const game = await db.query.gamesTable.findFirst({ where: eq(gamesTable.id, waitingGame.id) });

  return res.json({
    gameId: game!.id,
    status: game!.status,
    stake: parseFloat(game!.stake),
    playerCount: game!.playerCount,
    prizePool: parseFloat(game!.prizePool),
    drawnNumbers: JSON.parse(game!.drawnNumbers || "[]"),
  });
});

router.post("/block-user", async (req, res) => {
  if (!await requireAdmin(req, res)) return;

  const { userId, blocked } = req.body;
  if (userId === undefined || blocked === undefined) {
    return res.status(400).json({ error: "userId and blocked required" });
  }

  await db.update(usersTable).set({ isBlocked: blocked }).where(eq(usersTable.id, userId));

  const user = await db.query.usersTable.findFirst({ where: eq(usersTable.id, userId) });
  return res.json({
    id: user!.id,
    telegramId: user!.telegramId,
    firstName: user!.firstName,
    username: user!.username,
    balance: parseFloat(user!.balance),
    bonusBalance: parseFloat(user!.bonusBalance),
    totalDeposited: parseFloat(user!.totalDeposited),
    isBlocked: user!.isBlocked,
    isAdmin: user!.isAdmin,
    createdAt: user!.createdAt.toISOString(),
  });
});

export default router;
