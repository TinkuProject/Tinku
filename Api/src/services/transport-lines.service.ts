import { TransportLinesDAO } from "../dao/transport-lines.dao";
import {
  TransportLineCreateInput, TransportLineUpdateInput, TransportLineIdInput,
} from "../validation/transport-lines.validation";
import { TransportLine } from "../dto/transport-line.dto";
import { EntityTransportRelationsService } from "./entity-transport-relations.service";
import { AppError } from "../utils/AppError";

export class TransportLinesService {
  constructor(
    private readonly dao: TransportLinesDAO,
    private readonly transportRelationsService: EntityTransportRelationsService
  ) { }

  async create(input: TransportLineCreateInput): Promise<TransportLine> {
    if (!await this.dao.vehicleTypeExists(input.vehicle_type_id)) {
      throw new AppError("El tipo de vehículo no existe", 400);
    }
    if (await this.dao.nameExists(input.name)) {
      throw new AppError("Ya existe una línea de transporte con ese nombre", 409);
    }
    const line = await this.dao.create({
      ...input,
      status: "inactive",
    });

    await this.transportRelationsService.refreshAllNearby();

    return line;
  }

  async getAll(): Promise<TransportLine[]> {
    return this.dao.findPublic();
  }

  async getAdmin(): Promise<TransportLine[]> {
    return this.dao.findAll();
  }

  async getActiveWithRoutes(): Promise<TransportLine[]> {
    return this.dao.findActiveWithRoutes();
  }

  async getById(input: TransportLineIdInput): Promise<TransportLine> {
    const line = await this.dao.findPublicById(input);

    if (!line) {
      throw new AppError("Línea de transporte no encontrada", 404);
    }

    return line;
  }

  async getByIds(ids: number[]): Promise<TransportLine[]> {
    if (!ids.length) return [];

    const uniqueIds = [...new Set(ids)];

    return this.dao.findByIds(uniqueIds);
  }

  async getByVehicleType(vehicle_type_id: number): Promise<TransportLine[]> {
    return this.dao.findByVehicleType(vehicle_type_id);
  }

  async update(input: TransportLineUpdateInput): Promise<TransportLine> {
    if (input.status === "archived") {
      throw new AppError("Usa la acción de archivar para eliminar una línea", 400);
    }
    const exists = await this.dao.exists({ id: input.id });

    if (!exists) {
      throw new AppError("Línea de transporte no encontrada", 404);
    }

    if (input.vehicle_type_id && !await this.dao.vehicleTypeExists(input.vehicle_type_id)) {
      throw new AppError("El tipo de vehículo no existe", 400);
    }
    if (input.name && await this.dao.nameExists(input.name, input.id)) {
      throw new AppError("Ya existe una línea de transporte con ese nombre", 409);
    }

    if (input.status === "active") {
      const pointCount = await this.dao.countRoutePoints(input.id);

      if (pointCount < 2) {
        throw new AppError("La línea necesita al menos dos puntos de ruta para activarse", 409);
      }
    }

    const line = await this.dao.update(input);

    await this.transportRelationsService.refreshAllNearby();

    return line;
  }

  async softDelete(input: TransportLineIdInput): Promise<TransportLine> {
    const exists = await this.dao.exists(input);

    if (!exists) {
      throw new AppError("Línea de transporte no encontrada", 404);
    }

    const line = await this.dao.softDelete(input);

    await this.transportRelationsService.refreshAllNearby();

    return line;
  }
}
