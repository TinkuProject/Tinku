import { VehicleTypesDAO } from "../dao/vehicle-types.dao";
import { VehicleTypeCreateInput, VehicleTypeUpdateInput, VehicleTypeIdInput,
} from "../validation/vehicle-types.validation";
import { VehicleType } from "../dto/vehicle-type.dto";
import { AppError } from "../utils/AppError";

export class VehicleTypesService {
  constructor(private readonly dao: VehicleTypesDAO) {}

  async create(input: VehicleTypeCreateInput): Promise<VehicleType> {
    if (await this.dao.nameExists(input.name)) {
      throw new AppError("Ya existe un tipo de vehículo con ese nombre", 409);
    }
    try {
      return await this.dao.create(input);
    } catch (error) {
      if ((error as { code?: string })?.code === "23505") {
        throw new AppError("Ya existe un tipo de vehículo con ese nombre", 409);
      }
      throw error;
    }
  }

  async getAll(): Promise<VehicleType[]> {
    return this.dao.findAll();
  }

  async getById(input: VehicleTypeIdInput): Promise<VehicleType> {
    const v = await this.dao.findById(input);

    if (!v) {
      throw new AppError("Tipo de vehículo no encontrado", 404);
    }

    return v;
  }

  async update(input: VehicleTypeUpdateInput): Promise<VehicleType> {
    const exists = await this.dao.exists({ id: input.id });

    if (!exists) {
      throw new AppError("Tipo de vehículo no encontrado", 404);
    }

    if (await this.dao.nameExists(input.name, input.id)) {
      throw new AppError("Ya existe un tipo de vehículo con ese nombre", 409);
    }

    try {
      return await this.dao.update(input);
    } catch (error) {
      if ((error as { code?: string })?.code === "23505") {
        throw new AppError("Ya existe un tipo de vehículo con ese nombre", 409);
      }
      throw error;
    }
  }

  async delete(input: VehicleTypeIdInput): Promise<void> {
    const exists = await this.dao.exists(input);

    if (!exists) {
      throw new AppError("Tipo de vehículo no encontrado", 404);
    }

    if (await this.dao.isInUse(input.id)) {
      throw new AppError("No se puede eliminar un tipo de vehículo que está en uso", 409);
    }

    await this.dao.delete(input);
  }
}
