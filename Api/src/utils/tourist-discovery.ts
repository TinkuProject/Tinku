export type TouristDiscoveryFilters = {
  query?: string;
  categoryId?: number;
  tagId?: number;
  openNow?: boolean;
  discoverUserId?: string;
};

// Keep matching accent/case insensitive without requiring a database extension.
export function discoveryTextSql(column: string): string {
  return `regexp_replace(translate(lower(trim(ltrim(trim(coalesce(${column}, '')), '#'))),
    'áéíóúüñ', 'aeiouun'), '[[:space:]]+', ' ', 'g')`;
}

export function touristDiscoveryWhere(filters: TouristDiscoveryFilters) {
  const values: unknown[] = [];
  const bind = (value: unknown) => { values.push(value); return `$${values.length}`; };
  const clauses = ["p.status = 'active'"];
  if (filters.openNow) clauses.push(`(entity_opening_status('tourist_place', p.id)->>'is_open')::boolean = true`);
  let preference = '';
  if (filters.discoverUserId) {
    const user = bind(filters.discoverUserId);
    clauses.push(`NOT EXISTS (SELECT 1 FROM user_visits v WHERE v.user_id=${user} AND v.entity_type='tourist_place' AND v.entity_id=p.id)`);
    preference = `((SELECT count(*) FROM user_visits v JOIN tourist_places preferred ON preferred.id=v.entity_id
      WHERE v.user_id=${user} AND v.entity_type='tourist_place' AND preferred.category_id=p.category_id)
      + (SELECT count(DISTINCT pt.tag_id) FROM tourist_place_tags pt JOIN tags t ON t.id=pt.tag_id AND t.status='active'
        WHERE pt.tourist_place_id=p.id AND EXISTS (SELECT 1 FROM tourist_place_tags old_tags
          JOIN user_visits v ON v.entity_id=old_tags.tourist_place_id AND v.entity_type='tourist_place'
          WHERE v.user_id=${user} AND old_tags.tag_id=pt.tag_id))) DESC, `;
  }
  if (filters.categoryId) clauses.push(`p.category_id = ${bind(filters.categoryId)}`);
  if (filters.tagId) clauses.push(`EXISTS (SELECT 1 FROM tourist_place_tags pt
    JOIN tags t ON t.id = pt.tag_id AND t.status = 'active'
    WHERE pt.tourist_place_id = p.id AND t.id = ${bind(filters.tagId)})`);
  if (filters.query) {
    const hashtag = filters.query.trim().startsWith('#');
    const text = filters.query.trim().replace(/^#+/, '').trim().toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
    // A bare '#' must not accidentally return the entire catalogue.
    if (!text) clauses.push('FALSE');
    else {
      const search = bind(hashtag ? text : `%${text.replace(/[\\%_]/g, '\\$&')}%`);
      const tagMatch = `EXISTS (SELECT 1 FROM tourist_place_tags pt
        JOIN tags t ON t.id = pt.tag_id AND t.status = 'active'
        WHERE pt.tourist_place_id = p.id
          AND ${discoveryTextSql('t.name')} ${hashtag ? '=' : 'LIKE'} ${search})`;
      clauses.push(hashtag ? tagMatch : `(${discoveryTextSql('p.name')} LIKE ${search}
        OR ${discoveryTextSql('p.description')} LIKE ${search} OR ${tagMatch})`);
    }
  }
  return { sql: clauses.join(' AND '), values, preference };
}
