export async function up(knex) {
  await knex.raw(`
    UPDATE users u
    SET role = 'VOLUNTEER',
        updated_at = NOW()
    FROM volunteer_profiles vp
    WHERE vp.user_id = u.id
      AND vp.verification_status = 'VERIFIED'
      AND u.role = 'USER';
  `);
}

export async function down() {
  // Intentionally no-op: role promotion cannot be safely distinguished from direct VOLUNTEER signups.
}
