export async function up(knex) {
  await knex.raw(`
    CREATE TABLE audit_logs (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      actor_id UUID NOT NULL REFERENCES users(id),
      action VARCHAR(60) NOT NULL,
      target_type VARCHAR(40) NOT NULL,
      target_id UUID NOT NULL,
      details JSONB NOT NULL DEFAULT '{}'::jsonb,
      ip_address VARCHAR(45) NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_audit_actor_created ON audit_logs (actor_id, created_at DESC);
    CREATE INDEX idx_audit_target ON audit_logs (target_type, target_id);
  `);
}

export async function down(knex) {
  await knex.raw('DROP TABLE IF EXISTS audit_logs;');
}
