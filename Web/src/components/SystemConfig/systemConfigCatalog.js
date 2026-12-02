export const SYSTEM_CONFIG_CATALOG = {
    upgrade_to_partner: { label: 'Costo para solicitar rol socio', unit: 'Tinkus', type: 'integer', min: 0, defaultValue: 100 },
    business_create_cost: { label: 'Costo para crear un negocio', unit: 'Tinkus', type: 'integer', min: 0, defaultValue: 25 },
    event_create_cost: { label: 'Costo para crear un evento', unit: 'Tinkus', type: 'integer', min: 0, defaultValue: 15 },
    discount_create_cost: { label: 'Costo para crear una promoción', unit: 'Tinkus', type: 'integer', min: 0, defaultValue: 10 },
    boost_create_cost: { label: 'Costo para crear un impulso', unit: 'Tinkus', type: 'integer', min: 0, defaultValue: 20 },
    product_publication_base_cost: { label: 'Costo base de publicación', unit: 'Tinkus', type: 'integer', min: 0, defaultValue: 5 },
    product_publication_stock_unit_cost: { label: 'Costo por unidad publicada', unit: 'Tinkus', type: 'integer', min: 0, defaultValue: 1 },
    product_publication_price_rate: { label: 'Factor de costo sobre el precio', unit: 'Tasa (0 a 1)', type: 'rate', min: 0, max: 1, defaultValue: 0.02 },
    marketplace_service_fee_rate: { label: 'Comisión del marketplace', unit: 'Tasa (0 a 1)', type: 'rate', min: 0, max: 1, defaultValue: 0.10 },
    marketplace_pickup_expiration_days: { label: 'Plazo para retirar pedidos', unit: 'Días', type: 'integer', min: 1, max: 365, defaultValue: 7 },
    warehouse_delivery_reward_tinkus: { label: 'Recompensa fallback por entrega', unit: 'Tinkus', type: 'integer', min: 0, defaultValue: 3 },
    warehouse_delivery_reward_small: { label: 'Recompensa por producto pequeño', unit: 'Tinkus', type: 'integer', min: 0, defaultValue: 1 },
    warehouse_delivery_reward_medium: { label: 'Recompensa por producto mediano', unit: 'Tinkus', type: 'integer', min: 0, defaultValue: 2 },
    warehouse_delivery_reward_large: { label: 'Recompensa por producto grande', unit: 'Tinkus', type: 'integer', min: 0, defaultValue: 3 },
};

export function getSystemConfigMeta(key) {
    return SYSTEM_CONFIG_CATALOG[key] || {
        label: key,
        unit: 'Valor',
        type: 'rate',
        min: undefined,
        max: undefined,
    };
}
