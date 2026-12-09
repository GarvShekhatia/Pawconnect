import { query } from '../config/db.js';

export async function getPostgisVersion() {
  const result = await query('SELECT PostGIS_Version() AS version');
  return result.rows[0]?.version || 'unknown';
}
