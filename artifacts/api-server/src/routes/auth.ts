import { Router } from "express";
import { db, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { transactionsTable } from "@workspace/db";

const router = Router();

const ADMIN_TELEGRAM_ID = "7014351193";
const SIGNUP_BONUS = 20;
const REFERRAL_BONUS = 2;

function generateReferralCode(): string {
  return nanoid(8).toUpperCase();
}

router.post("/register", async (req, res) => {
  try {
    const { telegramId, firstName, lastName, username, referralCode } = req.body;

    if (!telegramId || !firstName) {
      return res.status(400).json({ error: "telegramId and firstName required" });
    }

    let existing = await db.query.usersTable.findFirst({
      where: eq(usersTable.telegramId, String(telegramId)),
    });

    if (existing) {
      return res.json({
        id: existing.id,
        telegramId: existing.telegramId,
        firstName: existing.firstName,
        lastName: existing.lastName,
        username: existing.username,
        balance: parseFloat(existing.balance),
        bonusBalance: parseFloat(existing.bonusBalance),
        totalDeposited: parseFloat(existing.totalDeposited),
        referralCode: existing.referralCode,
        isBlocked: existing.isBlocked,
        isAdmin: existing.isAdmin,
        currentGameId: existing.currentGameId,
        createdAt: existing.createdAt.toISOString(),
      });
    }

    const newCode = generateReferralCode();
    let referredById: number | undefined;

    if (referralCode) {
      const referrer = await db.query.usersTable.findFirst({
        where: eq(usersTable.referralCode, referralCode),
      });
      if (referrer) {
        referredById = referrer.id;
      }
    }

    const isAdmin = String(telegramId) === ADMIN_TELEGRAM_ID;

    const [newUser] = await db.insert(usersTable).values({
      telegramId: String(telegramId),
      firstName,
      lastName: lastName || null,
      username: username || null,
      referralCode: newCode,
      referredBy: referredById || null,
      isAdmin,
      balance: "0",
      bonusBalance: String(SIGNUP_BONUS),
      totalDeposited: "0",
    }).returning();

    await db.insert(transactionsTable).values({
      userId: newUser.id,
      type: "bonus",
      amount: String(SIGNUP_BONUS),
      status: "approved",
      note: "Sign-up bonus",
    });

    if (referredById) {
      const referrer = await db.query.usersTable.findFirst({ where: eq(usersTable.id, referredById) });
      if (referrer) {
        const newBonus = parseFloat(referrer.bonusBalance) + REFERRAL_BONUS;
        await db.update(usersTable)
          .set({ bonusBalance: String(newBonus) })
          .where(eq(usersTable.id, referredById));
      }

      await db.insert(transactionsTable).values({
        userId: referredById,
        type: "bonus",
        amount: String(REFERRAL_BONUS),
        status: "approved",
        note: `Referral bonus for inviting ${firstName}`,
      });
    }

    return res.json({
      id: newUser.id,
      telegramId: newUser.telegramId,
      firstName: newUser.firstName,
      lastName: newUser.lastName,
      username: newUser.username,
      balance: parseFloat(newUser.balance),
      bonusBalance: parseFloat(newUser.bonusBalance),
      totalDeposited: parseFloat(newUser.totalDeposited),
      referralCode: newUser.referralCode,
      isBlocked: newUser.isBlocked,
      isAdmin: newUser.isAdmin,
      currentGameId: newUser.currentGameId,
      createdAt: newUser.createdAt.toISOString(),
    });
  } catch (error) {
    console.error("Register error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/me", async (req, res) => {
  const telegramId = req.headers["x-telegram-id"] as string;
  if (!telegramId) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  const user = await db.query.usersTable.findFirst({
    where: eq(usersTable.telegramId, telegramId),
  });
  if (!user) {
    return res.status(404).json({ error: "User not found" });
  }
  return res.json({
    id: user.id,
    telegramId: user.telegramId,
    firstName: user.firstName,
    lastName: user.lastName,
    username: user.username,
    balance: parseFloat(user.balance),
    bonusBalance: parseFloat(user.bonusBalance),
    totalDeposited: parseFloat(user.totalDeposited),
    referralCode: user.referralCode,
    isBlocked: user.isBlocked,
    isAdmin: user.isAdmin,
    currentGameId: user.currentGameId,
    createdAt: user.createdAt.toISOString(),
  });
});

export default router;
