import { query } from '../config/database.config';

export async function openingStatuses(type: 'business' | 'tourist_place', ids: number[]) {
  if (!ids.length) return {};
  const { rows } = await query(`SELECT id, entity_opening_status($1, id) AS status
    FROM unnest($2::bigint[]) id`, [type, ids]);
  return Object.fromEntries(rows.map(row => [row.id, row.status]));
}
