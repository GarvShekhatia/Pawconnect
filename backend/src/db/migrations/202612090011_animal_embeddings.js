export async function up(knex) {
  await knex.raw(`
    CREATE TABLE animal_embeddings (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      animal_id UUID NOT NULL REFERENCES animals(id) ON DELETE CASCADE,
      image_id UUID NOT NULL REFERENCES animal_images(id) ON DELETE CASCADE,
      embedding_model VARCHAR(80) NOT NULL,
      embedding_version VARCHAR(40) NOT NULL DEFAULT 'v1',
      dimension INTEGER NOT NULL CHECK (dimension > 0),
      embedding_vector DOUBLE PRECISION[] NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (image_id, embedding_model, embedding_version)
    );

    CREATE INDEX idx_animal_embeddings_animal ON animal_embeddings (animal_id, created_at DESC);
  `);
}

export async function down(knex) {
  await knex.raw(`
    DROP INDEX IF EXISTS idx_animal_embeddings_animal;
    DROP TABLE IF EXISTS animal_embeddings CASCADE;
  `);
}
