import { DbClient } from "../types/db-client";
import { TouristPlace } from "../dto/tourist-place.dto";
import { TouristPlaceCreateInput, TouristPlaceUpdateInput,
  TouristPlaceIdInput, TouristPlaceCategoryInput,
} from "../validation/tourist-places.validation";
import { buildPoint, parseLocation } from "../utils/location";
import { query as sqlQuery } from "../config/database.config";
import { TouristDiscoveryFilters, touristDiscoveryWhere } from "../utils/tourist-discovery";

export class TouristPlacesDAO {
  private table = "tourist_places";
  constructor(private readonly db: DbClient) {}

  private mapToEntity(data: any): TouristPlace {
    const parsed = parseLocation(data.location);

    if (!parsed) {
      throw new Error("Location is required but was null from DB");
    }

    return {
      id: data.id,
      category_id: data.category_id,
      name: data.name,
      description: data.description ?? null,
      address: data.address ?? null,
      created_by: data.created_by ?? null,
      location: parsed,
      status: data.status,
      created_at: new Date(data.created_at),
      updated_at: data.updated_at ? new Date(data.updated_at) : null,
    };
  }

  async create(
    input: TouristPlaceCreateInput,
    createdBy?: string
  ): Promise<TouristPlace> {
    const { location, ...rest } = input;

    const payload = {
      ...rest,
      created_by: createdBy ?? null,
      location: buildPoint({
        coordinates: [location.longitude, location.latitude],
      }),
    };

    const { data, error } = await this.db
      .from(this.table)
      .insert(payload)
      .select("*")
      .single();

    if (error) throw error;

    return this.mapToEntity(data);
  }

  async findAll(limit?: number, offset = 0): Promise<TouristPlace[]> {
    let query = this.db
      .from(this.table)
      .select("*")
      .in("status", ["active", "inactive"])
      .order("created_at", { ascending: false });

    if (limit !== undefined) {
      query = query.range(offset, offset + limit - 1);
    }

    const { data, error } = await query;

    if (error) throw error;

    return (data ?? []).map((item) => this.mapToEntity(item));
  }

  async findPublic(
    limit?: number,
    offset = 0,
    filters: TouristDiscoveryFilters = {}
  ): Promise<TouristPlace[]> {
    const where = touristDiscoveryWhere(filters);
    const paging = limit === undefined ? '' :
      ` LIMIT $${where.values.push(limit)} OFFSET $${where.values.push(offset)}`;
    const { rows } = await sqlQuery(`SELECT p.*
      FROM tourist_places p WHERE ${where.sql}
      ORDER BY ${where.preference}p.created_at DESC, p.id DESC${paging}`, where.values);
    return rows.map((item) => this.mapToEntity(item));
  }

  async countPublic(
    filters: TouristDiscoveryFilters = {}
  ): Promise<number> {
    const where = touristDiscoveryWhere(filters);
    const { rows } = await sqlQuery(`SELECT count(*)::integer AS total
      FROM tourist_places p WHERE ${where.sql}`, where.values);
    return rows[0]?.total ?? 0;
  }

  async discoveryTags(filters: TouristDiscoveryFilters = {}) {
    // Counts describe the current search/category before selecting an interest.
    const contextFilters = { ...filters };
    delete contextFilters.tagId;
    const where = touristDiscoveryWhere(contextFilters);
    const { rows } = await sqlQuery(`SELECT t.id, t.name, count(DISTINCT p.id)::integer AS place_count
      FROM tags t JOIN tourist_place_tags pt ON pt.tag_id = t.id
      JOIN tourist_places p ON p.id = pt.tourist_place_id
      WHERE t.status = 'active' AND ${where.sql}
      GROUP BY t.id, t.name ORDER BY place_count DESC, t.name, t.id LIMIT 24`, where.values);
    return rows;
  }

  async tagsForPublicPlaces(ids: number[]) {
    if (!ids.length) return {};
    const { rows } = await sqlQuery(`SELECT pt.tourist_place_id, t.id, t.name
      FROM tourist_place_tags pt JOIN tags t ON t.id = pt.tag_id
      JOIN tourist_places p ON p.id = pt.tourist_place_id
      WHERE p.status = 'active' AND t.status = 'active' AND p.id = ANY($1::bigint[])
      ORDER BY t.name, t.id`, [ids]);
    const result: Record<string, { id: number; name: string }[]> = {};
    for (const row of rows) (result[row.tourist_place_id] ??= []).push({ id: row.id, name: row.name });
    return result;
  }

  async findMine(userId: string, limit?: number, offset = 0): Promise<TouristPlace[]> {
    let query = this.db
      .from(this.table)
      .select("*")
      .eq("created_by", userId)
      .in("status", ["active", "inactive"])
      .order("created_at", { ascending: false });

    if (limit !== undefined) {
      query = query.range(offset, offset + limit - 1);
    }

    const { data, error } = await query;

    if (error) throw error;

    return (data ?? []).map((item) => this.mapToEntity(item));
  }

  async findById(input: TouristPlaceIdInput): Promise<TouristPlace | null> {
    const { data, error } = await this.db
      .from(this.table)
      .select("*")
      .eq("id", input.id)
      .maybeSingle();

    if (error) throw error;

    return data ? this.mapToEntity(data) : null;
  }

  async findPublicById(input: TouristPlaceIdInput): Promise<TouristPlace | null> {
    const { data, error } = await this.db
      .from(this.table)
      .select("*")
      .eq("id", input.id)
      .eq("status", "active")
      .maybeSingle();

    if (error) throw error;
    return data ? this.mapToEntity(data) : null;
  }

  async findByIds(ids: number[]): Promise<TouristPlace[]> {
    if (ids.length === 0) return [];

    const { data, error } = await this.db
      .from(this.table)
      .select("*")
      .in("id", ids)
      .eq("status", "active");

    if (error) throw error;

    return (data ?? []).map((item) => this.mapToEntity(item));
  }

  async findByCategory(
    input: TouristPlaceCategoryInput
  ): Promise<TouristPlace[]> {
    const { data, error } = await this.db
      .from(this.table)
      .select("*")
      .eq("category_id", input.category_id)
      .eq("status", "active");

    if (error) throw error;

    return (data ?? []).map((item) => this.mapToEntity(item));
  }

  async update(input: TouristPlaceUpdateInput): Promise<TouristPlace> {
    const { id, location, ...rest } = input;

    const payload: any = {
      ...rest,
      updated_at: new Date().toISOString(),
    };

    if (location) {
      payload.location = buildPoint({
        coordinates: [location.longitude, location.latitude],
      });
    }

    const { data, error } = await this.db
      .from(this.table)
      .update(payload)
      .eq("id", id)
      .select("*")
      .single();

    if (error) throw error;

    return this.mapToEntity(data);
  }

  async softDelete(input: TouristPlaceIdInput): Promise<TouristPlace> {
    const { data, error } = await this.db
      .from(this.table)
      .update({
        status: "archived",
        updated_at: new Date().toISOString(),
      })
      .eq("id", input.id)
      .select("*")
      .single();

    if (error) throw error;

    return this.mapToEntity(data);
  }

  async exists(input: TouristPlaceIdInput): Promise<boolean> {
    const { data, error } = await this.db
      .from(this.table)
      .select("id")
      .eq("id", input.id)
      .maybeSingle();

    if (error) throw error;

    return !!data;
  }
}
