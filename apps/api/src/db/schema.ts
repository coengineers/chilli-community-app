import {
  pgTable,
  uuid,
  text,
  timestamp,
  integer,
  boolean,
  jsonb,
  primaryKey,
} from "drizzle-orm/pg-core";
// Migration adds the auth.users FK, RLS and Storage policies. Review SQL alongside this schema.
export const profiles = pgTable("profiles", {
  id: uuid("id").primaryKey(),
  displayName: text("display_name").notNull().default(""),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
// This week (Epic 1). Open weeks only are readable by members (see the migration's row rules).
export const weeks = pgTable("weeks", {
  id: uuid("id").primaryKey().defaultRandom(),
  number: integer("number").notNull().unique(),
  title: text("title").notNull(),
  isTest: boolean("is_test").notNull().default(false),
  isDraft: boolean("is_draft").notNull().default(false),
  opensAt: timestamp("opens_at", { withTimezone: true }).notNull(),
  recipe: jsonb("recipe").notNull(),
  video: jsonb("video").notNull(),
  post: jsonb("post").notNull(),
});
// Each member's own ticks (row rules: only the member reads, adds and removes their own).
export const ticks = pgTable(
  "ticks",
  {
    memberId: uuid("member_id").notNull(),
    weekId: uuid("week_id")
      .notNull()
      .references(() => weeks.id, { onDelete: "cascade" }),
    thing: text("thing").notNull(),
    tickedAt: timestamp("ticked_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.memberId, table.weekId, table.thing] }),
  ],
);
// The pages every member has from the start (read by members only).
export const startPages = pgTable("start_pages", {
  slug: text("slug").primaryKey(),
  position: integer("position").notNull(),
  title: text("title").notNull(),
  summary: text("summary").notNull(),
  intro: text("intro").notNull(),
  isDraft: boolean("is_draft").notNull().default(true),
  photo: jsonb("photo"),
  sections: jsonb("sections").notNull(),
});
