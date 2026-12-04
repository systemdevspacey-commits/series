import {
  sqliteTable,
  text,
  integer,
  primaryKey,
} from "drizzle-orm/sqlite-core";

export const series = sqliteTable("series", {
  id: text().primaryKey(),
  owner: text().notNull(),
  title: text().notNull(),
  genre: text().notNull(),
  synopsis: text().notNull(),
  cover: text().notNull(),
  episodes: text().notNull(),
  access: text().notNull(),
  price: integer().notNull(),
  status: text().notNull(),
  created: integer().notNull(),
});
export const settings = sqliteTable("settings", {
  key: text().primaryKey(),
  value: text().notNull(),
});
export const favorites = sqliteTable(
  "favorites",
  { user: text().notNull(), series: text().notNull() },
  (t) => [primaryKey({ columns: [t.user, t.series] })],
);
export const progress = sqliteTable(
  "progress",
  {
    user: text().notNull(),
    series: text().notNull(),
    episode: integer().notNull(),
    seconds: integer().notNull(),
    updated: integer().notNull(),
  },
  (t) => [primaryKey({ columns: [t.user, t.series] })],
);
export const orders = sqliteTable("orders", {
  id: text().primaryKey(),
  user: text().notNull(),
  provider: text().notNull(),
  item: text().notNull(),
  kind: text().notNull(),
  amount: integer().notNull(),
  state: text().notNull(),
  remote: text(),
  sub: text(),
  created: integer().notNull(),
});
export const receipts = sqliteTable("receipts", {
  id: text().primaryKey(),
  orderId: text().notNull(),
  until: integer().notNull(),
  voided: integer().notNull().default(0),
  charge: text(),
});
export const earnings = sqliteTable("earnings", {
  id: text().primaryKey(),
  owner: text().notNull(),
  series: text().notNull(),
  description: text().notNull(),
  gross: integer().notNull(),
  percent: integer().notNull(),
  amount: integer().notNull(),
  created: integer().notNull(),
});
