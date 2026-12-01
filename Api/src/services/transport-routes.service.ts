import { TransportRoutesDAO } from "../dao/transport-routes.dao";
import { TransportRouteCreateInput, TransportRouteUpdateInput,
  TransportRouteIdInput, TransportRouteByLineInput,
  TransportRouteMoveInput,
} from "../validation/transport-routes.validation";
import { TransportRoute } from "../dto/transport-route.dto";
import { EntityTransportRelationsService } from "./entity-transport-relations.service";
import { AppError } from "../utils/AppError";

export class TransportRoutesService {
  constructor(
    private readonly dao: TransportRoutesDAO,
    private readonly transportRelationsService: EntityTransportRelationsService
  ) { }

  async create(input: TransportRouteCreateInput): Promise<TransportRoute> {
    await this.validateCreate(input);
    let route: TransportRoute;
    try {
      route = await this.dao.create(input);
    } catch (error) {
      if ((error as { code?: string })?.code === "23505") {
        throw new AppError("Route point order already exists", 409);
      }
      throw error;
    }

    await this.dao.syncLineStatusByRouteCount(route.transport_line_id);
    await this.refreshNearbySafely();

    return route;
  }

  async createBulk(inputs: TransportRouteCreateInput[]): Promise<TransportRoute[]> {
    if (inputs.length === 0) throw new AppError("Route points are required", 400);
    const keys = inputs.map((input) =>
      `${input.transport_line_id}:${input.direction}:${input.stop_order}`
    );
    if (new Set(keys).size !== keys.length) {
      throw new AppError("Route point order already exists", 409);
    }
    for (const input of inputs) await this.validateCreate(input);
    let routes: TransportRoute[];
    try {
      routes = await this.dao.createBulk(inputs);
    } catch (error) {
      if ((error as { code?: string })?.code === "23505") {
        throw new AppError("Route point order already exists", 409);
      }
      throw error;
    }
    const lineIds = [...new Set(routes.map((route) => route.transport_line_id))];

    for (const lineId of lineIds) {
      await this.dao.syncLineStatusByRouteCount(lineId);
    }

    await this.refreshNearbySafely();

    return routes;
  }

  async getByLine(
    input: TransportRouteByLineInput
  ): Promise<TransportRoute[]> {
    return this.dao.findByLine(input);
  }

  async getAdminByLine(input: TransportRouteByLineInput): Promise<TransportRoute[]> {
    return this.dao.findAdminByLine(input);
  }

  async getAdminByLineAndDirection(
    transportLineId: number,
    direction: string
  ): Promise<TransportRoute[]> {
    return this.dao.findAdminByLineAndDirection(transportLineId, direction);
  }

  async getByLineAndDirection(
    transport_line_id: number,
    direction: string
  ): Promise<TransportRoute[]> {
    return this.dao.findByLineAndDirection(
      transport_line_id,
      direction
    );
  }

  async getByLines(
    lineIds: number[],
    direction?: string
  ): Promise<Record<string, TransportRoute[]>> {
    return this.dao.findByLines(lineIds, direction);
  }

  async update(input: TransportRouteUpdateInput): Promise<TransportRoute> {
    const exists = await this.dao.exists({ id: input.id });

    if (!exists) {
      throw new Error("Transport route not found");
    }

    const route = await this.dao.update(input);

    await this.refreshNearbySafely();

    return route;
  }

  async delete(input: TransportRouteIdInput): Promise<void> {
    const route = await this.dao.findById(input);

    if (!route) {
      throw new Error("Transport route not found");
    }

    await this.dao.delete(input);
    await this.dao.compactDirection(route.transport_line_id, route.direction);
    await this.dao.syncLineStatusByRouteCount(route.transport_line_id);
    await this.refreshNearbySafely();
  }

  async move(input: TransportRouteMoveInput): Promise<TransportRoute> {
    const exists = await this.dao.exists({ id: input.id });
    if (!exists) throw new AppError("Transport route not found", 404);
    return this.dao.move(input.id, input.move);
  }

  private async validateCreate(input: TransportRouteCreateInput): Promise<void> {
    if (!await this.dao.lineCanBeManaged(input.transport_line_id)) {
      throw new AppError("Transport line not found", 404);
    }
    if (await this.dao.orderExists(
      input.transport_line_id,
      input.direction,
      input.stop_order
    )) {
      throw new AppError("Route point order already exists", 409);
    }
  }

  private async refreshNearbySafely(): Promise<void> {
    try {
      await this.transportRelationsService.refreshAllNearby();
    } catch (error) {
      console.error("Could not refresh nearby transport relations", error);
    }
  }
}
