import { apiFetch } from '@/services/apiClient';

function toArray(response) {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.data)) return response.data;
  if (Array.isArray(response?.items)) return response.items;
  if (Array.isArray(response?.products)) return response.products;
  return [];
}

async function listByBusiness(businessId, { signal } = {}) {
  const id = Number(businessId);

  if (!Number.isInteger(id) || id <= 0) {
    throw new Error('El ID del negocio es requerido');
  }

  const response = await apiFetch(`/products/business/${id}`, {
    method: 'GET',
    signal,
  });
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const error = new Error(
      data?.message || data?.error || 'No se pudieron cargar los productos.'
    );
    error.status = response.status;
    throw error;
  }

  return toArray(data);
}

const ProductService = { listByBusiness };

export { listByBusiness };
export default ProductService;
