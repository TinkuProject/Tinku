-- Reverse lookup for discovery by interest; the existing composite key starts
-- with tourist_place_id and serves detail lookups in the opposite direction.
CREATE INDEX IF NOT EXISTS idx_tourist_place_tags_tag_place
  ON tourist_place_tags(tag_id, tourist_place_id);
