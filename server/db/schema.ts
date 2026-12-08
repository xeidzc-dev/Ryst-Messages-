import { bigint, boolean, index, integer, pgTable, text, uniqueIndex } from 'drizzle-orm/pg-core';

export const rystUsers = pgTable(
  'ryst_users',
  {
    id: text('id').primaryKey(),
    username: text('username').notNull(),
    usernameLower: text('username_lower').notNull(),
    passwordSalt: text('password_salt').notNull(),
    passwordHash: text('password_hash').notNull(),
    createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  },
  (table) => [uniqueIndex('ryst_users_username_lower_key').on(table.usernameLower)]
);

export const rystBottles = pgTable(
  'ryst_bottles',
  {
    id: text('id').primaryKey(),
    recipient: text('recipient').notNull(),
    senderLabel: text('sender_label').notNull(),
    bottleColor: text('bottle_color').notNull(),
    ciphertext: text('ciphertext').notNull(),
    iv: text('iv').notNull(),
    saltOrSeal: text('salt_or_seal').notNull(),
    isPassphraseLocked: boolean('is_passphrase_locked').notNull().default(false),
    hasMedia: boolean('has_media').notNull().default(false),
    readCount: integer('read_count').notNull().default(0),
    lastReadAt: bigint('last_read_at', { mode: 'number' }),
    createdAt: bigint('created_at', { mode: 'number' }).notNull(),
    ownerUserId: text('owner_user_id'),
    ownerProofHash: text('owner_proof_hash'),
  },
  (table) => [
    index('ryst_bottles_created_at_idx').on(table.createdAt),
    index('ryst_bottles_owner_user_id_idx').on(table.ownerUserId),
  ]
);

export const rystSessions = pgTable(
  'ryst_sessions',
  {
    tokenHash: text('token_hash').primaryKey(),
    userId: text('user_id').notNull(),
    expiresAt: bigint('expires_at', { mode: 'number' }).notNull(),
  },
  (table) => [index('ryst_sessions_expires_at_idx').on(table.expiresAt)]
);

export type RystUser = typeof rystUsers.$inferSelect;
export type RystBottle = typeof rystBottles.$inferSelect;
