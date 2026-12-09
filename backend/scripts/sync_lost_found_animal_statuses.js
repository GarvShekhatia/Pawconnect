import { pool, withTransaction } from '../src/config/db.js';

const applyChanges = process.argv.includes('--apply');

async function findMismatches(client = pool) {
  const forwardRes = await client.query(`
    SELECT
      r.id AS report_id,
      r.report_type,
      r.status AS report_status,
      r.reunited_with_report_id,
      a.id AS animal_id,
      a.name AS animal_name,
      a.listing_type,
      a.status AS animal_status,
      r.status AS target_animal_status
    FROM lost_found_reports r
    JOIN animals a ON a.id = r.animal_id
    WHERE r.status IN ('REUNITED', 'CLOSED')
      AND a.status NOT IN ('ARCHIVED', 'REMOVED')
      AND a.status <> r.status
    ORDER BY r.updated_at DESC
  `);

  const reverseRes = await client.query(`
    SELECT
      a.id AS animal_id,
      a.name AS animal_name,
      a.listing_type,
      a.status AS animal_status,
      r.id AS report_id,
      r.report_type,
      r.status AS report_status,
      CASE
        WHEN a.status = 'REUNITED' THEN 'REUNITED'
        ELSE 'CLOSED'
      END AS target_report_status
    FROM animals a
    JOIN lost_found_reports r ON r.animal_id = a.id
    WHERE a.status IN ('REUNITED', 'CLOSED', 'ARCHIVED', 'REMOVED')
      AND r.status IN ('ACTIVE', 'POSSIBLE_MATCH')
    ORDER BY a.updated_at DESC
  `);

  const counterpartRes = await client.query(`
    SELECT
      r1.id AS source_report_id,
      r1.status AS source_report_status,
      r2.id AS counterpart_report_id,
      r2.status AS counterpart_report_status,
      r2.reunited_with_report_id AS counterpart_link,
      a2.id AS counterpart_animal_id,
      a2.name AS counterpart_animal_name,
      a2.status AS counterpart_animal_status
    FROM lost_found_reports r1
    JOIN lost_found_reports r2 ON r2.id = r1.reunited_with_report_id
    JOIN animals a2 ON a2.id = r2.animal_id
    WHERE r1.status = 'REUNITED'
      AND (
        r2.status IN ('ACTIVE', 'POSSIBLE_MATCH')
        OR (r2.status = 'REUNITED' AND r2.reunited_with_report_id IS NULL)
        OR (a2.status NOT IN ('ARCHIVED', 'REMOVED', 'REUNITED'))
      )
    ORDER BY r1.updated_at DESC
  `);

  return {
    forward: forwardRes.rows,
    reverse: reverseRes.rows,
    counterpart: counterpartRes.rows,
  };
}

async function main() {
  try {
    const mismatches = await findMismatches(pool);
    const totalCount =
      mismatches.forward.length + mismatches.reverse.length + mismatches.counterpart.length;

    console.log(
      JSON.stringify(
        {
          mode: applyChanges ? 'APPLY' : 'DRY_RUN',
          counts: {
            forwardReportToAnimal: mismatches.forward.length,
            reverseAnimalToReport: mismatches.reverse.length,
            counterpartLinkSync: mismatches.counterpart.length,
            totalOutOfSync: totalCount,
          },
          rowsToUpdate: mismatches,
        },
        null,
        2
      )
    );

    if (!applyChanges) {
      console.log('Dry-run complete. Re-run with --apply after approval to update these rows.');
      return;
    }

    if (totalCount === 0) {
      console.log('No out-of-sync rows found. Nothing to update.');
      return;
    }

    const updatedCounts = await withTransaction(async (client) => {
      const fwd = await client.query(`
        UPDATE animals a
        SET status = r.status,
            version = a.version + 1,
            updated_at = NOW()
        FROM lost_found_reports r
        WHERE r.animal_id = a.id
          AND r.status IN ('REUNITED', 'CLOSED')
          AND a.status NOT IN ('ARCHIVED', 'REMOVED')
          AND a.status <> r.status
      `);

      const rev = await client.query(`
        UPDATE lost_found_reports r
        SET status = CASE WHEN a.status = 'REUNITED' THEN 'REUNITED' ELSE 'CLOSED' END,
            reunited_at = CASE
              WHEN a.status = 'REUNITED' THEN COALESCE(r.reunited_at, NOW())
              ELSE r.reunited_at
            END,
            updated_at = NOW()
        FROM animals a
        WHERE r.animal_id = a.id
          AND a.status IN ('REUNITED', 'CLOSED', 'ARCHIVED', 'REMOVED')
          AND r.status IN ('ACTIVE', 'POSSIBLE_MATCH')
      `);

      const ctrReport = await client.query(`
        UPDATE lost_found_reports r2
        SET status = 'REUNITED',
            reunited_with_report_id = COALESCE(r2.reunited_with_report_id, r1.id),
            reunited_at = COALESCE(r2.reunited_at, r1.reunited_at, NOW()),
            updated_at = NOW()
        FROM lost_found_reports r1
        WHERE r1.status = 'REUNITED'
          AND r2.id = r1.reunited_with_report_id
          AND r2.status <> 'CLOSED'
          AND (
            r2.status IN ('ACTIVE', 'POSSIBLE_MATCH')
            OR (r2.status = 'REUNITED' AND r2.reunited_with_report_id IS NULL)
          )
      `);

      const ctrAnimal = await client.query(`
        UPDATE animals a2
        SET status = 'REUNITED',
            version = a2.version + 1,
            updated_at = NOW()
        FROM lost_found_reports r1
        JOIN lost_found_reports r2 ON r2.id = r1.reunited_with_report_id
        WHERE r1.status = 'REUNITED'
          AND a2.id = r2.animal_id
          AND a2.status NOT IN ('ARCHIVED', 'REMOVED', 'REUNITED')
      `);

      return {
        animalsUpdatedFromReport: fwd.rowCount,
        reportsUpdatedFromAnimal: rev.rowCount,
        counterpartReportsUpdated: ctrReport.rowCount,
        counterpartAnimalsUpdated: ctrAnimal.rowCount,
      };
    });

    console.log('Sync applied successfully:', JSON.stringify(updatedCounts, null, 2));
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Status sync failed:', err);
  process.exit(1);
});
