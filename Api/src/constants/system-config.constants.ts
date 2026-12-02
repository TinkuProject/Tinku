export type SystemConfigValueType = "integer" | "rate";

export interface SystemConfigDefinition {
  label: string;
  unit: string;
  type: SystemConfigValueType;
  min: number;
  max?: number;
  defaultValue: number;
  public: boolean;
}

export const SYSTEM_CONFIG_CATALOG: Record<string, SystemConfigDefinition> = {
  upgrade_to_partner: { label: "Costo para solicitar rol socio", unit: "Tinkus", type: "integer", min: 0, defaultValue: 100, public: true },
  business_create_cost: { label: "Costo para crear un negocio", unit: "Tinkus", type: "integer", min: 0, defaultValue: 25, public: true },
  event_create_cost: { label: "Costo para crear un evento", unit: "Tinkus", type: "integer", min: 0, defaultValue: 15, public: true },
  discount_create_cost: { label: "Costo para crear una promoción", unit: "Tinkus", type: "integer", min: 0, defaultValue: 10, public: true },
  boost_create_cost: { label: "Costo para crear un impulso", unit: "Tinkus", type: "integer", min: 0, defaultValue: 20, public: true },
  product_publication_base_cost: { label: "Costo base de publicación", unit: "Tinkus", type: "integer", min: 0, defaultValue: 5, public: false },
  product_publication_stock_unit_cost: { label: "Costo por unidad publicada", unit: "Tinkus", type: "integer", min: 0, defaultValue: 1, public: false },
  product_publication_price_rate: { label: "Factor de costo sobre el precio", unit: "Tasa", type: "rate", min: 0, max: 1, defaultValue: 0.02, public: false },
  marketplace_service_fee_rate: { label: "Comisión del marketplace", unit: "Tasa", type: "rate", min: 0, max: 1, defaultValue: 0.10, public: false },
  marketplace_pickup_expiration_days: { label: "Plazo para retirar pedidos", unit: "Días", type: "integer", min: 1, max: 365, defaultValue: 7, public: false },
  warehouse_delivery_reward_tinkus: { label: "Recompensa fallback por entrega", unit: "Tinkus", type: "integer", min: 0, defaultValue: 3, public: false },
  warehouse_delivery_reward_small: { label: "Recompensa por producto pequeño", unit: "Tinkus", type: "integer", min: 0, defaultValue: 1, public: false },
  warehouse_delivery_reward_medium: { label: "Recompensa por producto mediano", unit: "Tinkus", type: "integer", min: 0, defaultValue: 2, public: false },
  warehouse_delivery_reward_large: { label: "Recompensa por producto grande", unit: "Tinkus", type: "integer", min: 0, defaultValue: 3, public: false },
};

export function getSystemConfigDefinition(key: string): SystemConfigDefinition {
  const definition = SYSTEM_CONFIG_CATALOG[key];
  if (!definition) throw new Error("Unknown system configuration key");
  return definition;
}

export function normalizeSystemConfigValue(key: string, rawValue: string): string {
  const definition = getSystemConfigDefinition(key);
  const trimmed = rawValue.trim();

  if (!trimmed) throw new Error("System configuration value is required");

  const value = Number(trimmed);
  if (!Number.isFinite(value)) throw new Error("System configuration value must be numeric");
  if (definition.type === "integer" && !Number.isInteger(value)) {
    throw new Error("System configuration value must be an integer");
  }
  if (value < definition.min || (definition.max !== undefined && value > definition.max)) {
    throw new Error("System configuration value is outside the allowed range");
  }

  return String(value);
}
