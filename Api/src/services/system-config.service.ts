import { SystemConfigDAO } from "../dao/system-config.dao";
import { KeyParamInput, UpdateConfigWithKeyInput } from "../validation/system-config.validation";
import { SystemConfig } from "../dto/system-config.dto";
import {
  SYSTEM_CONFIG_CATALOG,
  getSystemConfigDefinition,
  normalizeSystemConfigValue,
} from "../constants/system-config.constants";

const DEFAULT_CONFIG_NUMBERS = Object.fromEntries(
  Object.entries(SYSTEM_CONFIG_CATALOG).map(([key, value]) => [key, value.defaultValue])
) as Record<string, number>;

export class SystemConfigService {
  constructor(private readonly dao: SystemConfigDAO) { }

  // =========================
  // BASIC
  // =========================

  async get(input: KeyParamInput): Promise<SystemConfig> {
    getSystemConfigDefinition(input.key);
    const config = await this.dao.get(input);

    if (!config) {
      if (DEFAULT_CONFIG_NUMBERS[input.key] !== undefined) {
        return {
          key: input.key,
          value: String(DEFAULT_CONFIG_NUMBERS[input.key]),
          description: "Default fallback value",
          updated_at: new Date(),
        };
      }
      throw new Error("Config not found");
    }

    return config;
  }

  async getAll(): Promise<SystemConfig[]> {
    const rows = await this.dao.getAll();
    return rows.filter((row) => SYSTEM_CONFIG_CATALOG[row.key] !== undefined);
  }

  async upsert(input: UpdateConfigWithKeyInput): Promise<SystemConfig> {
    const definition = getSystemConfigDefinition(input.key);
    const existing = await this.dao.get({ key: input.key });
    const normalizedValue = input.value !== undefined
      ? normalizeSystemConfigValue(input.key, input.value)
      : undefined;

    // 🔴 CREATE
    if (!existing) {
      if (input.value === undefined) {
        throw new Error("Value is required for new config");
      }

      return this.dao.upsert({
        key: input.key,
        value: normalizedValue!,
        description: input.description ?? definition.label,
      });
    }

    // 🟢 UPDATE
    const updated = await this.dao.updateExisting({
      key: input.key,
      value: normalizedValue ?? existing.value,
      description:
        input.description !== undefined
          ? input.description
          : existing.description,
    }, input.expected_updated_at);

    if (!updated) throw new Error("System configuration was modified by another administrator");
    return updated;
  }

  // =========================
  // HELPERS
  // =========================

  async getValue(key: string): Promise<string> {
    const value = await this.dao.getValue(key);

    if (value === null) {
      if (DEFAULT_CONFIG_NUMBERS[key] !== undefined) {
        return String(DEFAULT_CONFIG_NUMBERS[key]);
      }
      throw new Error(`Config "${key}" not found`);
    }

    return value;
  }

  async getNumber(key: string): Promise<number> {
    const definition = getSystemConfigDefinition(key);
    if (!definition.public) throw new Error("System configuration is not public");
    const value = await this.dao.getNumber(key);

    if (value === null) {
      if (DEFAULT_CONFIG_NUMBERS[key] !== undefined) {
        return DEFAULT_CONFIG_NUMBERS[key];
      }
      throw new Error(`Config "${key}" not found`);
    }

    return value;
  }

  async getNumberOrDefault(
    key: string,
    defaultValue: number
  ): Promise<number> {
    return this.dao.getNumberOrDefault(key, defaultValue);
  }
}
