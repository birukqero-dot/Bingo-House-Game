import { Router } from "express";
import { db, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import crypto from "crypto";
import { transactionsTable } from "@workspace/db";

const router = Router();

const ADMIN_TELEGRAM_ID = "7014351193";
const SIGNUP_BONUS = 20;
const REFERRAL_BONUS = 2;

/**
 * Verify the hash signature provided by the Telegram Login Widget.
 * https://core.telegram.org/widgets/login#checking-authorization
 */
function verifyTelegramLogin(payload: Record<string, any>, botToken: string): boolean {
  const { hash, ...rest } = payload;
  if (!hash) return false;
  const checkString = Object.keys(rest)
    .sort()
    .map(k => `${k}=${rest[k]}`)
    .join("\n");
  const secret = crypto.createHash("sha256").update(botToken).digest();
  const computed = crypto.createHmac("sha256", secret).update(checkString).digest("hex");
  return computed === hash;
}

function generateReferralCode(): string {
  return nanoid(8).toUpperCase();
}

function userToProfile(u: any) {
  return {
    id: u.id,
    telegramId: u.telegramId,
    firstName: u.firstName,
    lastName: u.lastName,
    username: u.username,
    photoUrl: u.photoUrl,
    balance: parseFloat(u.balance),
    bonusBalance: parseFloat(u.bonusBalance),
    totalDeposited: parseFloat(u.totalDeposited),
    referralCode: u.referralCode,
    isBlocked: u.isBlocked,
    isAdmin: u.isAdmin,
    currentGameId: u.currentGameId,
    createdAt: u.createdAt instanceof Date ? u.createdAt.toISOString() : u.createdAt,
  };
}

interface UpsertInput {
  telegramId: string;
  firstName: string;
  lastName?: string | null;
  username?: string | null;
  photoUrl?: string | null;
  referralCode?: string | null;
}

async function upsertTelegramUser(input: UpsertInput) {
  let existing = await db.query.usersTable.findFirst({
    where: eq(usersTable.telegramId, input.telegramId),
  });

  if (existing) {
    const updates: Record<string, any> = {};
    if (input.firstName && input.firstName !== existing.firstName) updates.firstName = input.firstName;
    if (input.lastName !== undefined && (input.lastName || null) !== existing.lastName) updates.lastName = input.lastName || null;
    if (input.username !== undefined && (input.username || null) !== existing.username) updates.username = input.username || null;
    if (input.photoUrl !== undefined && (input.photoUrl || null) !== existing.photoUrl) updates.photoUrl = input.photoUrl || null;
    if (Object.keys(updates).length > 0) {
      await db.update(usersTable).set(updates).where(eq(usersTable.id, existing.id));
      existing = { ...existing, ...updates } as any;
    }
    return existing!;
  }

  const newCode = generateReferralCode();
  let referredById: number | undefined;
  if (input.referralCode) {
    const referrer = await db.query.usersTable.findFirst({
      where: eq(usersTable.referralCode, input.referralCode),
    });
    if (referrer) referredById = referrer.id;
  }

  const isAdmin = input.telegramId === ADMIN_TELEGRAM_ID;
  const [newUser] = await db.insert(usersTable).values({
    telegramId: input.telegramId,
    firstName: input.firstName,
    lastName: input.lastName || null,
    username: input.username || null,
    photoUrl: input.photoUrl || null,
    referralCode: newCode,
    referredBy: referredById || null,
    isAdmin,
    balance: "0",
    bonusBalance: String(SIGNUP_BONUS),
    totalDeposited: "0",
  }).returning();

  await db.insert(transactionsTable).values({
    userId: newUser.id, type: "bonus",
    amount: String(SIGNUP_BONUS), status: "approved", note: "Sign-up bonus",
  });

  if (referredById) {
    const referrer = await db.query.usersTable.findFirst({ where: eq(usersTable.id, referredById) });
    if (referrer) {
      const newBonus = parseFloat(referrer.bonusBalance) + REFERRAL_BONUS;
      await db.update(usersTable).set({ bonusBalance: String(newBonus) }).where(eq(usersTable.id, referredById));
    }
    await db.insert(transactionsTable).values({
      userId: referredById, type: "bonus",
      amount: String(REFERRAL_BONUS), status: "approved",
      note: `Referral bonus for inviting ${input.firstName}`,
    });
  }
  return newUser;
}

router.post("/register", async (req, res) => {
  try {
    const { telegramId, firstName, lastName, username, photoUrl, referralCode } = req.body;
    if (!telegramId || !firstName) {
      return res.status(400).json({ error: "telegramId and firstName required" });
    }
    const user = await upsertTelegramUser({
      telegramId: String(telegramId),
      firstName, lastName, username, photoUrl, referralCode,
    });
    return res.json(userToProfile(user));
  } catch (error) {
    console.error("Register error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
});

/**
 * Telegram Login Widget callback — verifies the signed payload using the bot token,
 * then registers (or returns) the user. Used when the app is opened in a regular browser
 * (outside of Telegram), so users can sign in with their Telegram account & phone.
 */
router.post("/telegram-login", async (req, res) => {
  try {
    const payload = req.body || {};
    const { id, first_name, last_name, username, photo_url, auth_date, hash, referralCode } = payload;

    if (!id || !first_name || !hash) {
      return res.status(400).json({ error: "Missing required Telegram login fields" });
    }

    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    if (!botToken) {
      return res.status(500).json({ error: "Telegram bot token not configured on server" });
    }

    const tgFields = { id, first_name, last_name, username, photo_url, auth_date };
    const cleanFields: Record<string, any> = {};
    for (const k of Object.keys(tgFields) as (keyof typeof tgFields)[]) {
      if (tgFields[k] !== undefined && tgFields[k] !== null) cleanFields[k] = tgFields[k];
    }

    if (!verifyTelegramLogin({ ...cleanFields, hash }, botToken)) {
      return res.status(401).json({ error: "Invalid Telegram login signature" });
    }

    // Reject auth payloads older than 24h
    if (auth_date && Date.now() / 1000 - Number(auth_date) > 86400) {
      return res.status(401).json({ error: "Telegram login expired" });
    }

    const user = await upsertTelegramUser({
      telegramId: String(id),
      firstName: first_name,
      lastName: last_name || null,
      username: username || null,
      photoUrl: photo_url || null,
      referralCode,
    });
    return res.json(userToProfile(user));
  } catch (err) {
    console.error("Telegram login error:", err);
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
    photoUrl: user.photoUrl,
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
