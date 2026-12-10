export async function up(knex) {
  await knex.raw(`
    ALTER TABLE animal_images
    ADD COLUMN IF NOT EXISTS image_sha256 VARCHAR(64) NULL;

    CREATE INDEX IF NOT EXISTS idx_animal_images_sha256
      ON animal_images (image_sha256)
      WHERE image_sha256 IS NOT NULL;
  `);
}

export async function down(knex) {
  await knex.raw(`
    DROP INDEX IF EXISTS idx_animal_images_sha256;
    ALTER TABLE animal_images
    DROP COLUMN IF EXISTS image_sha256;
  `);
}
