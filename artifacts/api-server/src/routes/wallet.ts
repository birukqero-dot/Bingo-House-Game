import { Router } from "express";
import { db, usersTable, transactionsTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";

const router = Router();

async function getUserByTelegramId(telegramId: string) {
  return db.query.usersTable.findFirst({
    where: eq(usersTable.telegramId, telegramId),
  });
}

router.get("/balance", async (req, res) => {
  const telegramId = req.headers["x-telegram-id"] as string;
  if (!telegramId) return res.status(401).json({ error: "Unauthorized" });

  const user = await getUserByTelegramId(telegramId);
  if (!user) return res.status(404).json({ error: "User not found" });

  const balance = parseFloat(user.balance);
  const bonusBalance = parseFloat(user.bonusBalance);

  return res.json({
    balance,
    bonusBalance,
    totalBalance: balance + bonusBalance,
  });
});

router.post("/deposit", async (req, res) => {
  const telegramId = req.headers["x-telegram-id"] as string;
  if (!telegramId) return res.status(401).json({ error: "Unauthorized" });

  const user = await getUserByTelegramId(telegramId);
  if (!user) return res.status(404).json({ error: "User not found" });
  if (user.isBlocked) return res.status(403).json({ error: "Account is blocked" });

  const { amount, method, referenceNumber } = req.body;

  if (!amount || amount <= 0) return res.status(400).json({ error: "Invalid amount" });
  if (!["telebirr", "cbe"].includes(method)) return res.status(400).json({ error: "Invalid method" });
  if (!referenceNumber) return res.status(400).json({ error: "Reference number required" });

  const [tx] = await db.insert(transactionsTable).values({
    userId: user.id,
    type: "deposit",
    amount: String(amount),
    method,
    status: "pending",
    referenceNumber,
  }).returning();

  return res.json({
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
  });
});

router.post("/withdraw", async (req, res) => {
  const telegramId = req.headers["x-telegram-id"] as string;
  if (!telegramId) return res.status(401).json({ error: "Unauthorized" });

  const user = await getUserByTelegramId(telegramId);
  if (!user) return res.status(404).json({ error: "User not found" });
  if (user.isBlocked) return res.status(403).json({ error: "Account is blocked" });

  const { amount, method, phoneNumber } = req.body;

  if (!amount || amount <= 0) return res.status(400).json({ error: "Invalid amount" });
  if (!["telebirr", "cbe"].includes(method)) return res.status(400).json({ error: "Invalid method" });
  if (!phoneNumber) return res.status(400).json({ error: "Phone number required" });

  const balance = parseFloat(user.balance);
  const bonusBalance = parseFloat(user.bonusBalance);
  const totalDeposited = parseFloat(user.totalDeposited);

  if (amount > balance) {
    if (bonusBalance >= amount) {
      if (totalDeposited < 100) {
        return res.status(400).json({
          error: "You need to deposit at least 100 ETB before withdrawing bonus balance",
        });
      }
    } else {
      return res.status(400).json({ error: "Insufficient balance" });
    }
  }

  const [tx] = await db.insert(transactionsTable).values({
    userId: user.id,
    type: "withdrawal",
    amount: String(amount),
    method,
    status: "pending",
    phoneNumber,
  }).returning();

  return res.json({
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
  });
});

router.get("/transactions", async (req, res) => {
  const telegramId = req.headers["x-telegram-id"] as string;
  if (!telegramId) return res.status(401).json({ error: "Unauthorized" });

  const user = await getUserByTelegramId(telegramId);
  if (!user) return res.status(404).json({ error: "User not found" });

  const txs = await db.query.transactionsTable.findMany({
    where: eq(transactionsTable.userId, user.id),
    orderBy: [desc(transactionsTable.createdAt)],
    limit: 50,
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

router.get("/referral", async (req, res) => {
  const telegramId = req.headers["x-telegram-id"] as string;
  if (!telegramId) return res.status(401).json({ error: "Unauthorized" });

  const user = await getUserByTelegramId(telegramId);
  if (!user) return res.status(404).json({ error: "User not found" });

  const referrals = await db.query.usersTable.findMany({
    where: eq(usersTable.referredBy, user.id),
  });

  const referralBonusTxs = await db.query.transactionsTable.findMany({
    where: and(
      eq(transactionsTable.userId, user.id),
      eq(transactionsTable.type, "bonus")
    ),
  });

  const referralEarnings = referralBonusTxs
    .filter(tx => tx.note?.startsWith("Referral bonus"))
    .reduce((sum, tx) => sum + parseFloat(tx.amount), 0);

  const botName = "pandabingo_bot";
  const referralLink = `https://t.me/${botName}/app?startapp=${user.referralCode}`;

  return res.json({
    referralCode: user.referralCode,
    referralLink,
    totalReferrals: referrals.length,
    totalEarned: referralEarnings,
  });
});

export default router;
