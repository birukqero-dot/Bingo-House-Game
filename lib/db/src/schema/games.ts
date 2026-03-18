import { pgTable, serial, text, numeric, integer, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const gamesTable = pgTable("games", {
  id: serial("id").primaryKey(),
  status: text("status").notNull().default("waiting"), // waiting, active, finished
  stake: numeric("stake", { precision: 12, scale: 2 }).notNull(),
  playerCount: integer("player_count").notNull().default(0),
  prizePool: numeric("prize_pool", { precision: 12, scale: 2 }).notNull().default("0"),
  drawnNumbers: text("drawn_numbers").notNull().default("[]"), // JSON array
  winnerId: integer("winner_id"),
  winnerCardId: integer("winner_card_id"),
  winnerPrize: numeric("winner_prize", { precision: 12, scale: 2 }),
  isActive: boolean("is_active").notNull().default(true),
  startedAt: timestamp("started_at"),
  finishedAt: timestamp("finished_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertGameSchema = createInsertSchema(gamesTable).omit({ id: true, createdAt: true });
export type InsertGame = z.infer<typeof insertGameSchema>;
export type Game = typeof gamesTable.$inferSelect;
