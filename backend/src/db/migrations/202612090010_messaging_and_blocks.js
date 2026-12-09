export async function up(knex) {
  await knex.raw(`
    CREATE TABLE conversations (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      pair_key VARCHAR(100) NOT NULL UNIQUE,
      animal_id UUID NULL REFERENCES animals(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE conversation_participants (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (conversation_id, user_id)
    );

    CREATE INDEX idx_conv_participants_user ON conversation_participants (user_id, conversation_id);

    CREATE TABLE messages (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      content TEXT NULL,
      attachment_url TEXT NULL,
      message_type VARCHAR(20) NOT NULL DEFAULT 'TEXT'
        CHECK (message_type IN ('TEXT', 'IMAGE')),
      read_at TIMESTAMPTZ NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_messages_conv_created ON messages (conversation_id, created_at ASC);

    CREATE TABLE blocked_users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      blocker_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      blocked_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reason TEXT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (blocker_id, blocked_id),
      CHECK (blocker_id <> blocked_id)
    );

    CREATE INDEX idx_blocked_users_blocker ON blocked_users (blocker_id);
    CREATE INDEX idx_blocked_users_pair ON blocked_users (blocker_id, blocked_id);

    ALTER TABLE reports
      ADD COLUMN IF NOT EXISTS message_id UUID NULL REFERENCES messages(id) ON DELETE SET NULL;
  `);
}

export async function down(knex) {
  await knex.raw(`
    ALTER TABLE reports DROP COLUMN IF EXISTS message_id;
    DROP INDEX IF EXISTS idx_blocked_users_pair;
    DROP INDEX IF EXISTS idx_blocked_users_blocker;
    DROP TABLE IF EXISTS blocked_users CASCADE;
    DROP INDEX IF EXISTS idx_messages_conv_created;
    DROP TABLE IF EXISTS messages CASCADE;
    DROP INDEX IF EXISTS idx_conv_participants_user;
    DROP TABLE IF EXISTS conversation_participants CASCADE;
    DROP TABLE IF EXISTS conversations CASCADE;
  `);
}
