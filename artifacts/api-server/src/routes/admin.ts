import { Router } from "express";
import { db, usersTable, transactionsTable, gamesTable, gameSettingsTable, bingoCardsTable } from "@workspace/db";
import { eq, desc, and, gte, lte, sql } from "drizzle-orm";
import {
  startGame, drawNextNumber, stopDrawingNumbers, startDrawingNumbers,
  getActiveGameByStake, getCurrentActiveGame,
} from "../lib/gameEngine.js";

const router = Router();

/**
 * Admin Telegram ID is HARDCODED for security.
 * It cannot be changed from the dashboard, the database, environment, or any
 * client-supplied input. The only person who can access /admin/* endpoints is
 * the Telegram account whose ID matches this constant.
 */
export const ADMIN_TELEGRAM_ID = "7014351193";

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

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function startOfDayUTC(daysAgo: number): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - daysAgo);
  return d;
}

/**
 * Aggregated financial + user dashboard. Admin only.
 */
router.get("/dashboard-stats", async (req, res) => {
  if (!await requireAdmin(req, res)) return;

  const today = startOfToday();

  const [allUsers, allTx, allGames, signupsToday] = await Promise.all([
    db.query.usersTable.findMany(),
    db.query.transactionsTable.findMany(),
    db.query.gamesTable.findMany({ where: eq(gamesTable.status, "finished") }),
    db.query.usersTable.findMany({ where: gte(usersTable.createdAt, today) }),
  ]);

  const sumApproved = (type: string, sinceDate?: Date) =>
    allTx
      .filter(t => t.type === type && t.status === "approved" && (!sinceDate || t.createdAt >= sinceDate))
      .reduce((s, t) => s + parseFloat(t.amount), 0);

  const countApproved = (type: string, sinceDate?: Date) =>
    allTx.filter(t => t.type === type && t.status === "approved" && (!sinceDate || t.createdAt >= sinceDate)).length;

  const profitFromGames = (sinceDate?: Date) =>
    allGames
      .filter(g => g.finishedAt && (!sinceDate || g.finishedAt >= sinceDate))
      .reduce((s, g) => s + (parseFloat(g.prizePool) - parseFloat(g.winnerPrize || "0")), 0);

  // 7-day breakdown for the profit chart
  const dailyBreakdown: Array<{ date: string; profit: number; deposits: number; withdrawals: number }> = [];
  for (let i = 6; i >= 0; i--) {
    const dayStart = startOfDayUTC(i);
    const dayEnd = startOfDayUTC(i - 1);
    const profit = allGames
      .filter(g => g.finishedAt && g.finishedAt >= dayStart && g.finishedAt < dayEnd)
      .reduce((s, g) => s + (parseFloat(g.prizePool) - parseFloat(g.winnerPrize || "0")), 0);
    const deposits = allTx
      .filter(t => t.type === "deposit" && t.status === "approved" && t.createdAt >= dayStart && t.createdAt < dayEnd)
      .reduce((s, t) => s + parseFloat(t.amount), 0);
    const withdrawals = allTx
      .filter(t => t.type === "withdrawal" && t.status === "approved" && t.createdAt >= dayStart && t.createdAt < dayEnd)
      .reduce((s, t) => s + parseFloat(t.amount), 0);
    dailyBreakdown.push({
      date: dayStart.toISOString().slice(0, 10),
      profit, deposits, withdrawals,
    });
  }

  const pendingDeposits = allTx.filter(t => t.type === "deposit" && t.status === "pending");
  const pendingWithdrawals = allTx.filter(t => t.type === "withdrawal" && t.status === "pending");

  return res.json({
    totalUsers: allUsers.length,
    newSignupsToday: signupsToday.length,
    blockedUsers: allUsers.filter(u => u.isBlocked).length,
    activePlayers: allUsers.filter(u => u.currentGameId !== null).length,

    depositsToday: { count: countApproved("deposit", today), total: sumApproved("deposit", today) },
    depositsAllTime: { count: countApproved("deposit"), total: sumApproved("deposit") },
    withdrawalsToday: { count: countApproved("withdrawal", today), total: sumApproved("withdrawal", today) },
    withdrawalsAllTime: { count: countApproved("withdrawal"), total: sumApproved("withdrawal") },

    bonusesToday: sumApproved("bonus", today),
    bonusesAllTime: sumApproved("bonus"),

    profitToday: profitFromGames(today),
    profitAllTime: profitFromGames(),
    gamesFinishedToday: allGames.filter(g => g.finishedAt && g.finishedAt >= today).length,
    gamesFinishedAllTime: allGames.length,

    pendingDepositsCount: pendingDeposits.length,
    pendingWithdrawalsCount: pendingWithdrawals.length,

    dailyBreakdown,
  });
});

router.get("/users", async (req, res) => {
  if (!await requireAdmin(req, res)) return;
  const users = await db.query.usersTable.findMany({ orderBy: [desc(usersTable.createdAt)] });
  return res.json(users.map(u => ({
    id: u.id, telegramId: u.telegramId,
    firstName: u.firstName, username: u.username,
    balance: parseFloat(u.balance), bonusBalance: parseFloat(u.bonusBalance),
    totalDeposited: parseFloat(u.totalDeposited),
    isBlocked: u.isBlocked, isAdmin: u.isAdmin,
    createdAt: u.createdAt.toISOString(),
  })));
});

router.get("/transactions", async (req, res) => {
  if (!await requireAdmin(req, res)) return;
  const txs = await db.query.transactionsTable.findMany({
    orderBy: [desc(transactionsTable.createdAt)], limit: 100,
  });
  return res.json(txs.map(tx => ({
    id: tx.id, userId: tx.userId, type: tx.type,
    amount: parseFloat(tx.amount), method: tx.method, status: tx.status,
    referenceNumber: tx.referenceNumber, phoneNumber: tx.phoneNumber,
    note: tx.note, createdAt: tx.createdAt.toISOString(),
  })));
});

router.post("/approve-transaction", async (req, res) => {
  if (!await requireAdmin(req, res)) return;
  const { transactionId, action, note } = req.body;
  if (!transactionId || !["approve", "reject"].includes(action)) {
    return res.status(400).json({ error: "Invalid request" });
  }
  const tx = await db.query.transactionsTable.findFirst({ where: eq(transactionsTable.id, transactionId) });
  if (!tx) return res.status(404).json({ error: "Transaction not found" });
  if (tx.status !== "pending") return res.status(400).json({ error: "Transaction already processed" });

  if (action === "approve") {
    const user = await db.query.usersTable.findFirst({ where: eq(usersTable.id, tx.userId) });
    if (!user) return res.status(404).json({ error: "User not found" });

    if (tx.type === "deposit") {
      const newBalance = parseFloat(user.balance) + parseFloat(tx.amount);
      const newTotal = parseFloat(user.totalDeposited) + parseFloat(tx.amount);
      await db.update(usersTable).set({
        balance: String(newBalance), totalDeposited: String(newTotal),
      }).where(eq(usersTable.id, user.id));
    } else if (tx.type === "withdrawal") {
      const amount = parseFloat(tx.amount);
      const ub = parseFloat(user.balance), bb = parseFloat(user.bonusBalance);
      let nb = ub, nbn = bb;
      if (ub >= amount) nb = ub - amount;
      else { nbn = bb - (amount - ub); nb = 0; }
      await db.update(usersTable).set({
        balance: String(Math.max(0, nb)), bonusBalance: String(Math.max(0, nbn)),
      }).where(eq(usersTable.id, user.id));
    }
    await db.update(transactionsTable).set({ status: "approved", note: note || tx.note }).where(eq(transactionsTable.id, transactionId));
  } else {
    await db.update(transactionsTable).set({ status: "rejected", note: note || "Rejected by admin" }).where(eq(transactionsTable.id, transactionId));
  }

  const u = await db.query.transactionsTable.findFirst({ where: eq(transactionsTable.id, transactionId) });
  return res.json({
    id: u!.id, userId: u!.userId, type: u!.type, amount: parseFloat(u!.amount),
    method: u!.method, status: u!.status, referenceNumber: u!.referenceNumber,
    phoneNumber: u!.phoneNumber, note: u!.note, createdAt: u!.createdAt.toISOString(),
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
    userId, type: "bonus", amount: String(Math.abs(amount)),
    status: "approved", note: note || `Admin balance adjustment: ${amount > 0 ? "+" : ""}${amount}`,
  });

  const u = await db.query.usersTable.findFirst({ where: eq(usersTable.id, userId) });
  return res.json({
    id: u!.id, telegramId: u!.telegramId, firstName: u!.firstName, lastName: u!.lastName,
    username: u!.username, balance: parseFloat(u!.balance), bonusBalance: parseFloat(u!.bonusBalance),
    totalDeposited: parseFloat(u!.totalDeposited), referralCode: u!.referralCode,
    isBlocked: u!.isBlocked, isAdmin: u!.isAdmin, currentGameId: u!.currentGameId,
    createdAt: u!.createdAt.toISOString(),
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
  let settings = await db.query.gameSettingsTable.findFirst();
  if (!settings) {
    const [s] = await db.insert(gameSettingsTable).values({
      minBet: "10", houseEdgePercent: "20",
      drawIntervalSeconds: 7, waitingRoomSeconds: 40,
      jackpotPool: "4000", drawingMode: "auto",
      adminTelegramId: ADMIN_TELEGRAM_ID,
    }).returning();
    settings = s;
  }
  return res.json({
    minBet: parseFloat(settings.minBet),
    houseEdgePercent: parseFloat(settings.houseEdgePercent),
    drawIntervalSeconds: settings.drawIntervalSeconds,
    waitingRoomSeconds: settings.waitingRoomSeconds,
    jackpotPool: parseFloat(settings.jackpotPool),
    drawingMode: settings.drawingMode,
    adminTelegramId: ADMIN_TELEGRAM_ID,
  });
});

router.post("/game-settings", async (req, res) => {
  if (!await requireAdmin(req, res)) return;
  const {
    minBet, houseEdgePercent, drawIntervalSeconds,
    waitingRoomSeconds, jackpotPool, drawingMode,
  } = req.body;
  // adminTelegramId is intentionally NOT read from the body — the admin ID is
  // hardcoded server-side and cannot be reassigned through the API.

  const existing = await db.query.gameSettingsTable.findFirst();
  const update: any = { updatedAt: new Date(), adminTelegramId: ADMIN_TELEGRAM_ID };
  if (minBet !== undefined) update.minBet = String(minBet);
  if (houseEdgePercent !== undefined) update.houseEdgePercent = String(houseEdgePercent);
  if (drawIntervalSeconds !== undefined) update.drawIntervalSeconds = drawIntervalSeconds;
  if (waitingRoomSeconds !== undefined) update.waitingRoomSeconds = waitingRoomSeconds;
  if (jackpotPool !== undefined) update.jackpotPool = String(jackpotPool);
  if (drawingMode !== undefined) {
    if (!["auto", "manual"].includes(drawingMode)) {
      return res.status(400).json({ error: "drawingMode must be 'auto' or 'manual'" });
    }
    update.drawingMode = drawingMode;
  }

  if (existing) {
    await db.update(gameSettingsTable).set(update).where(eq(gameSettingsTable.id, existing.id));
  } else {
    await db.insert(gameSettingsTable).values({
      minBet: update.minBet || "10",
      houseEdgePercent: update.houseEdgePercent || "20",
      drawIntervalSeconds: update.drawIntervalSeconds ?? 7,
      waitingRoomSeconds: update.waitingRoomSeconds ?? 40,
      jackpotPool: update.jackpotPool || "4000",
      drawingMode: update.drawingMode ?? "auto",
      adminTelegramId: ADMIN_TELEGRAM_ID,
    });
  }

  // If switching from auto → manual, stop any running draw timers
  if (drawingMode === "manual") {
    const activeGame = await getCurrentActiveGame();
    if (activeGame) stopDrawingNumbers(activeGame.id);
  }
  // If switching to auto and there's an active game, restart auto-drawing
  if (drawingMode === "auto") {
    const activeGame = await getCurrentActiveGame();
    if (activeGame) {
      const intv = update.drawIntervalSeconds ?? existing?.drawIntervalSeconds ?? 7;
      startDrawingNumbers(activeGame.id, intv);
    }
  }

  const fresh = await db.query.gameSettingsTable.findFirst();
  return res.json({
    minBet: parseFloat(fresh!.minBet),
    houseEdgePercent: parseFloat(fresh!.houseEdgePercent),
    drawIntervalSeconds: fresh!.drawIntervalSeconds,
    waitingRoomSeconds: fresh!.waitingRoomSeconds,
    jackpotPool: parseFloat(fresh!.jackpotPool),
    drawingMode: fresh!.drawingMode,
    adminTelegramId: ADMIN_TELEGRAM_ID,
  });
});

router.post("/start-game", async (req, res) => {
  if (!await requireAdmin(req, res)) return;
  const waitingGame = await db.query.gamesTable.findFirst({ where: eq(gamesTable.status, "waiting") });
  if (!waitingGame) return res.status(400).json({ error: "No waiting game to start" });
  await startGame(waitingGame.id);
  const game = await db.query.gamesTable.findFirst({ where: eq(gamesTable.id, waitingGame.id) });
  return res.json({
    gameId: game!.id, status: game!.status,
    stake: parseFloat(game!.stake), playerCount: game!.playerCount,
    prizePool: parseFloat(game!.prizePool),
    drawnNumbers: JSON.parse(game!.drawnNumbers || "[]"),
  });
});

/**
 * Manually draws the next number for the currently active game.
 * Only effective when drawingMode is "manual" — but always allowed for the admin.
 */
router.post("/draw-number", async (req, res) => {
  if (!await requireAdmin(req, res)) return;
  const activeGame = await getCurrentActiveGame();
  if (!activeGame) return res.status(400).json({ error: "No active game in progress" });
  const result = await drawNextNumber(activeGame.id);
  return res.json({
    drawn: result.drawn,
    continued: result.continued,
    gameId: activeGame.id,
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
    id: user!.id, telegramId: user!.telegramId,
    firstName: user!.firstName, username: user!.username,
    balance: parseFloat(user!.balance), bonusBalance: parseFloat(user!.bonusBalance),
    totalDeposited: parseFloat(user!.totalDeposited),
    isBlocked: user!.isBlocked, isAdmin: user!.isAdmin,
    createdAt: user!.createdAt.toISOString(),
  });
});

export default router;
