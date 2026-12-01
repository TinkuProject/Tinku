import { DbClient } from "../types/db-client";
import { TransportRoute } from "../dto/transport-route.dto";
import { TransportRouteCreateInput, TransportRouteUpdateInput,
  TransportRouteIdInput, TransportRouteByLineInput,
} from "../validation/transport-routes.validation";
import { buildPoint, parseLocation } from "../utils/location";

export class TransportRoutesDAO {
  private table = "transport_routes";
  constructor(private readonly db: DbClient) { }

  private mapToEntity(data: any): TransportRoute {
    const parsed = parseLocation(data.location);

    if (!parsed) {
      throw new Error("Location is required but was null from DB");
    }

    return {
      id: data.id,
      transport_line_id: data.transport_line_id,
      direction: data.direction,
      stop_order: data.stop_order,
      location: parsed,
    };
  }

  async create(input: TransportRouteCreateInput): Promise<TransportRoute> {
    const { location, ...rest } = input;

    const payload = {
      ...rest,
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

  async createBulk(inputs: TransportRouteCreateInput[]): Promise<TransportRoute[]> {
    const payload = inputs.map((input) => {
      const { location, ...rest } = input;

      return {
        ...rest,
        location: buildPoint({
          coordinates: [location.longitude, location.latitude],
        }),
      };
    });

    const { data, error } = await this.db
      .from(this.table)
      .insert(payload)
      .select("*");

    if (error) {
      console.error("DB ERROR:", error);
      throw error;
    }

    return (data ?? []).map((i) => this.mapToEntity(i));
  }

  async findByLine(
    input: TransportRouteByLineInput
  ): Promise<TransportRoute[]> {
    const { data, error } = await this.db
      .from(this.table)
      .select("*, transport_lines!inner(status)")
      .eq("transport_line_id", input.transport_line_id)
      .eq("transport_lines.status", "active")
      .order("stop_order");

    if (error) throw error;

    return (data ?? []).map((i) => this.mapToEntity(i));
  }

  async findAdminByLine(
    input: TransportRouteByLineInput
  ): Promise<TransportRoute[]> {
    const { data, error } = await this.db.from(this.table).select("*")
      .eq("transport_line_id", input.transport_line_id).order("stop_order");
    if (error) throw error;
    return (data ?? []).map((i) => this.mapToEntity(i));
  }

  async findByLineAndDirection(
    transport_line_id: number,
    direction: string
  ): Promise<TransportRoute[]> {
    const { data, error } = await this.db
      .from(this.table)
      .select("*, transport_lines!inner(status)")
      .eq("transport_line_id", transport_line_id)
      .eq("direction", direction)
      .eq("transport_lines.status", "active")
      .order("stop_order");

    if (error) throw error;

    return (data ?? []).map((i) => this.mapToEntity(i));
  }

  async findAdminByLineAndDirection(
    transportLineId: number,
    direction: string
  ): Promise<TransportRoute[]> {
    const { data, error } = await this.db.from(this.table).select("*")
      .eq("transport_line_id", transportLineId)
      .eq("direction", direction).order("stop_order");
    if (error) throw error;
    return (data ?? []).map((i) => this.mapToEntity(i));
  }

  async findById(input: TransportRouteIdInput): Promise<TransportRoute | null> {
    const { data, error } = await this.db
      .from(this.table)
      .select("*")
      .eq("id", input.id)
      .maybeSingle();

    if (error) throw error;

    return data ? this.mapToEntity(data) : null;
  }

  async findByLines(
    lineIds: number[],
    direction?: string
  ): Promise<Record<string, TransportRoute[]>> {
    const uniqueIds = [...new Set(lineIds)];

    let query = this.db
      .from(this.table)
      .select("*, transport_lines!inner(status)")
      .in("transport_line_id", uniqueIds)
      .eq("transport_lines.status", "active")
      .order("transport_line_id")
      .order("direction")
      .order("stop_order");

    if (direction) {
      query = query.eq("direction", direction);
    }

    const { data, error } = await query;

    if (error) throw error;

    const result: Record<string, TransportRoute[]> = {};

    for (const row of data ?? []) {
      const mapped = this.mapToEntity(row);
      const key = String(mapped.transport_line_id);

      if (!result[key]) {
        result[key] = [];
      }

      result[key].push(mapped);
    }

    return result;
  }

  async update(input: TransportRouteUpdateInput): Promise<TransportRoute> {
    const { id, location, ...rest } = input;

    const payload: any = {
      ...rest,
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

  async delete(input: TransportRouteIdInput): Promise<void> {
    const { error } = await this.db
      .from(this.table)
      .delete()
      .eq("id", input.id);

    if (error) throw error;
  }

  async lineCanBeManaged(transportLineId: number): Promise<boolean> {
    const { data, error } = await this.db.from("transport_lines").select("id")
      .eq("id", transportLineId).in("status", ["active", "inactive"]).maybeSingle();
    if (error) throw error;
    return !!data;
  }

  async orderExists(
    transportLineId: number,
    direction: string,
    stopOrder: number
  ): Promise<boolean> {
    const { data, error } = await this.db.from(this.table).select("id")
      .eq("transport_line_id", transportLineId)
      .eq("direction", direction)
      .eq("stop_order", stopOrder)
      .limit(1);
    if (error) throw error;
    return (data ?? []).length > 0;
  }

  async compactDirection(
    transportLineId: number,
    direction: string
  ): Promise<void> {
    const { data, error } = await this.db.from(this.table).select("id, stop_order")
      .eq("transport_line_id", transportLineId)
      .eq("direction", direction)
      .order("stop_order")
      .order("id");
    if (error) throw error;

    for (let index = 0; index < (data ?? []).length; index += 1) {
      const row = data![index];
      if (row.stop_order === index) continue;
      const { error: updateError } = await this.db.from(this.table)
        .update({ stop_order: index }).eq("id", row.id);
      if (updateError) throw updateError;
    }
  }

  async move(id: number, move: "up" | "down"): Promise<TransportRoute> {
    const { data, error } = await this.db.rpc("move_transport_route_point", {
      p_route_id: id,
      p_move: move,
    });
    if (error) throw error;
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) throw new Error("Transport route not found");
    return this.mapToEntity(row);
  }

  async syncLineStatusByRouteCount(transportLineId: number): Promise<void> {
    const { count, error: countError } = await this.db
      .from(this.table)
      .select("id", { count: "exact", head: true })
      .eq("transport_line_id", transportLineId)
      .eq("direction", "outbound");

    if (countError) throw countError;

    const nextStatus = (count ?? 0) >= 2 ? "active" : "inactive";

    const { error } = await this.db
      .from("transport_lines")
      .update({
        status: nextStatus,
        updated_at: new Date().toISOString(),
      })
      .eq("id", transportLineId)
      .neq("status", "archived");

    if (error) throw error;
  }

  async exists(input: TransportRouteIdInput): Promise<boolean> {
    const { data, error } = await this.db
      .from(this.table)
      .select("id")
      .eq("id", input.id)
      .maybeSingle();

    if (error) throw error;

    return !!data;
  }
}
