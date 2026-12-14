import {
  integer,
  primaryKey,
  sqliteTable,
  text,
} from 'drizzle-orm/sqlite-core';

export const members = sqliteTable('members', {
  id: text('id').primaryKey(),
  displayName: text('display_name').notNull(),
  timeZone: text('time_zone').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' })
    .notNull()
    .$defaultFn(() => {
      return new Date();
    }),
});

export const submissions = sqliteTable(
  'submissions',
  {
    memberId: text('member_id')
      .notNull()
      .references(() => {
        return members.id;
      }),
    localDate: text('local_date').notNull(),
    messageId: text('message_id').notNull().unique(),
    submittedAt: integer('submitted_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => {
    return [primaryKey({ columns: [table.memberId, table.localDate] })];
  },
);

export const aliases = sqliteTable('aliases', {
  alias: text('alias').primaryKey(),
  phone: text('phone').notNull().unique(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' })
    .notNull()
    .$defaultFn(() => {
      return new Date();
    }),
});

export const excusedDays = sqliteTable(
  'excused_days',
  {
    memberId: text('member_id')
      .notNull()
      .references(() => {
        return members.id;
      }),
    localDate: text('local_date').notNull(),
  },
  (table) => {
    return [primaryKey({ columns: [table.memberId, table.localDate] })];
  },
);
