export type BusinessDiscoveryFilters = {
  query?: string; categoryId?: number; businessType?: string; excludeBusinessType?: string;
  openNow?: boolean; hasPromotion?: boolean; discoverUserId?: string;
};

export function businessDiscoveryWhere(filters: BusinessDiscoveryFilters) {
  const values: unknown[] = [];
  const bind = (value: unknown) => { values.push(value); return `$${values.length}`; };
  const clauses = ["b.status = 'active'", 'b.validated = true'];
  if (filters.query) clauses.push(`b.name ILIKE ${bind(`%${filters.query}%`)}`);
  if (filters.categoryId) clauses.push(`b.category_id = ${bind(filters.categoryId)}`);
  if (filters.businessType) clauses.push(`b.business_type = ${bind(filters.businessType)}`);
  if (filters.excludeBusinessType) clauses.push(`b.business_type <> ${bind(filters.excludeBusinessType)}`);
  if (filters.openNow) clauses.push(`(entity_opening_status('business', b.id)->>'is_open')::boolean = true`);
  if (filters.hasPromotion) clauses.push(`EXISTS (SELECT 1 FROM discounts d WHERE d.business_id=b.id
    AND d.status='active' AND d.start_date <= CURRENT_TIMESTAMP AND d.end_date > CURRENT_TIMESTAMP)`);
  let preference = '';
  if (filters.discoverUserId) {
    const user = bind(filters.discoverUserId);
    clauses.push(`NOT EXISTS (SELECT 1 FROM user_visits v WHERE v.user_id=${user} AND v.entity_type='business' AND v.entity_id=b.id)`);
    preference = `(SELECT count(*) FROM user_visits v JOIN businesses preferred ON preferred.id=v.entity_id
      WHERE v.user_id=${user} AND v.entity_type='business' AND preferred.category_id=b.category_id) DESC, `;
  }
  return { sql: clauses.join(' AND '), values, preference };
}
