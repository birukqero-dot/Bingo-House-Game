import { pgTable, serial, integer, text, boolean, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const bingoCardsTable = pgTable("bingo_cards", {
  id: serial("id").primaryKey(),
  userId: integer("user_id"), // nullable - cards belong to no one until claimed
  gameId: integer("game_id").notNull(),
  cardNumber: integer("card_number").notNull(), // 1-400, the slot number in the pool
  numbers: text("numbers").notNull(), // JSON 5x5 array (null for FREE space)
  isSelected: boolean("is_selected").notNull().default(false),
  markedNumbers: text("marked_numbers").notNull().default("[]"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => ({
  uniqGameCard: uniqueIndex("bingo_cards_game_card_unique").on(t.gameId, t.cardNumber),
}));

export const insertBingoCardSchema = createInsertSchema(bingoCardsTable).omit({ id: true, createdAt: true });
export type InsertBingoCard = z.infer<typeof insertBingoCardSchema>;
export type BingoCard = typeof bingoCardsTable.$inferSelect;
