export async function up(knex) {
  await knex.raw('CREATE EXTENSION IF NOT EXISTS pgcrypto;');
  await knex.raw('CREATE EXTENSION IF NOT EXISTS postgis;');
  await knex.raw(`
    DO $$
    BEGIN
      CREATE EXTENSION IF NOT EXISTS vector;
    EXCEPTION
      WHEN OTHERS THEN
        RAISE NOTICE 'pgvector extension is not installed on this PostgreSQL server; skipping for Phase 1.';
    END $$;
  `);
}

export async function down() {
  // Extensions are shared database capabilities; intentionally left intact on rollback.
}
