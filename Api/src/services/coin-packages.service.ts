import { CoinPackagesDAO } from "../dao/coin-packages.dao";
import { CoinPackage } from "../dto/coin-package.dto";
import { CoinPackageCreateInput, CoinPackageUpdateInput,
} from "../validation/coin-packages.validation";
import { BasicStatus } from "../constants/enums.constants";

export class CoinPackagesService {
  constructor(private dao: CoinPackagesDAO) { }

  async create(data: CoinPackageCreateInput): Promise<CoinPackage> {
    const normalizedName = data.name.trim();
    const existing = await this.dao.findByName(normalizedName);

    if (existing) {
      throw new Error("A coin package with this name already exists");
    }

    return this.dao.create({ ...data, name: normalizedName });
  }

  async getAll(): Promise<CoinPackage[]> {
    return this.dao.findAll();
  }

  async getAllAdmin(): Promise<CoinPackage[]> {
    return this.dao.findAllAdmin();
  }

  async getById(id: number): Promise<CoinPackage> {
    const pkg = await this.dao.findById(id);

    if (!pkg) {
      throw new Error("Coin package not found");
    }

    return pkg;
  }

  async getActiveById(id: number): Promise<CoinPackage> {
    const pkg = await this.dao.findActiveById(id);

    if (!pkg) {
      throw new Error("Coin package not available");
    }

    return pkg;
  }

  async getPartnerUpgradePackage(): Promise<CoinPackage> {
    const pkg = await this.dao.findPartnerUpgradePackage();

    if (!pkg) {
      throw new Error("partner_upgrade package not found");
    }

    return pkg;
  }

  async update(
    id: number,
    data: CoinPackageUpdateInput
  ): Promise<CoinPackage> {
    const existing = await this.dao.findById(id);

    if (!existing) {
      throw new Error("Coin package not found");
    }

    if (existing.status === "archived") {
      throw new Error("Cannot update an archived coin package");
    }

    const isPartnerUpgrade = existing.name.trim().toLowerCase() === "partner_upgrade";
    const normalizedName = data.name?.trim();

    if (isPartnerUpgrade && normalizedName && normalizedName !== existing.name) {
      throw new Error("The partner_upgrade package cannot be renamed");
    }

    if (isPartnerUpgrade && data.status && data.status !== "active") {
      throw new Error("The partner_upgrade package must remain active");
    }

    if (normalizedName && normalizedName !== existing.name) {
      const duplicate = await this.dao.findByName(normalizedName);
      if (duplicate && duplicate.id !== id) {
        throw new Error("A coin package with this name already exists");
      }
    }

    return this.dao.update(id, {
      ...data,
      ...(normalizedName !== undefined ? { name: normalizedName } : {}),
    });
  }

  async softDelete(id: number): Promise<CoinPackage> {
    const existing = await this.dao.findById(id);

    if (!existing) {
      throw new Error("Coin package not found");
    }

    if (existing.name.trim().toLowerCase() === "partner_upgrade") {
      throw new Error("The partner_upgrade package cannot be archived");
    }

    if (existing.status === "archived") {
      throw new Error("Coin package already archived");
    }

    return this.dao.softDelete(id);
  }

  async activate(id: number): Promise<CoinPackage> {
    const existing = await this.dao.findById(id);

    if (!existing) {
      throw new Error("Coin package not found");
    }

    if (existing.status === "archived") {
      throw new Error("Cannot activate an archived coin package");
    }

    return this.dao.activate(id);
  }

  async deactivate(id: number): Promise<CoinPackage> {
    const existing = await this.dao.findById(id);

    if (!existing) {
      throw new Error("Coin package not found");
    }

    if (existing.name.trim().toLowerCase() === "partner_upgrade") {
      throw new Error("The partner_upgrade package must remain active");
    }

    if (existing.status === "archived") {
      throw new Error("Cannot deactivate an archived coin package");
    }

    return this.dao.deactivate(id);
  }

  async getByFilters(params: {
    status?: BasicStatus;
  }): Promise<CoinPackage[]> {
    return this.dao.findByFilters(params);
  }
}
