import { pgTable, serial, integer, text, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const bingoCardsTable = pgTable("bingo_cards", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  gameId: integer("game_id").notNull(),
  numbers: text("numbers").notNull(), // JSON 5x5 array (null for FREE space)
  isSelected: boolean("is_selected").notNull().default(false),
  markedNumbers: text("marked_numbers").notNull().default("[]"), // JSON array of marked numbers
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertBingoCardSchema = createInsertSchema(bingoCardsTable).omit({ id: true, createdAt: true });
export type InsertBingoCard = z.infer<typeof insertBingoCardSchema>;
export type BingoCard = typeof bingoCardsTable.$inferSelect;
