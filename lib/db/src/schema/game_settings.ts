import { pgTable, serial, numeric, integer, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const gameSettingsTable = pgTable("game_settings", {
  id: serial("id").primaryKey(),
  minBet: numeric("min_bet", { precision: 12, scale: 2 }).notNull().default("10"),
  houseEdgePercent: numeric("house_edge_percent", { precision: 5, scale: 2 }).notNull().default("20"),
  drawIntervalSeconds: integer("draw_interval_seconds").notNull().default(7),
  waitingRoomSeconds: integer("waiting_room_seconds").notNull().default(40),
  jackpotPool: numeric("jackpot_pool", { precision: 12, scale: 2 }).notNull().default("4000"),
  drawingMode: text("drawing_mode").notNull().default("auto"), // 'auto' | 'manual'
  adminTelegramId: text("admin_telegram_id").notNull().default("7014351193"),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertGameSettingsSchema = createInsertSchema(gameSettingsTable).omit({ id: true, updatedAt: true });
export type InsertGameSettings = z.infer<typeof insertGameSettingsSchema>;
export type GameSettings = typeof gameSettingsTable.$inferSelect;
