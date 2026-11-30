import { apiFetch } from '@/services/apiClient';

const BASE = '/financial-transactions';

async function request(path, options = {}) {
    const response = await apiFetch(path, {
        ...options,
        headers: {
            Accept: 'application/json',
            ...(options.headers || {}),
        },
    });

    if (response.status === 204) return null;

    const contentType = response.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');
    const data = isJson
        ? await response.json().catch(() => null)
        : await response.text().catch(() => null);

    if (!response.ok) {
        const error = new Error(
            data?.message || data?.error || `Error HTTP ${response.status}`
        );
        error.status = response.status;
        error.data = data;
        throw error;
    }

    return data;
}

function filtersQuery(filters = {}) {
    const params = new URLSearchParams();

    for (const key of ['type', 'status']) {
        const value = filters[key];
        if (typeof value === 'string' && value.trim()) {
            params.set(key, value.trim());
        }
    }

    const query = params.toString();
    return query ? `?${query}` : '';
}

export function listMyFinancialTransactions(filters = {}, options = {}) {
    return request(`${BASE}/me${filtersQuery(filters)}`, options);
}

export function listLatestMyFinancialTransactions(options = {}) {
    return request(`${BASE}/me/latest`, options);
}

export function getFinancialTransaction(id, options = {}) {
    const transactionId = Number(id);
    if (!Number.isSafeInteger(transactionId) || transactionId <= 0) {
        throw new Error('id debe ser un entero positivo');
    }

    return request(`${BASE}/${transactionId}`, options);
}

export const FinancialTransactionsService = {
    listMine: listMyFinancialTransactions,
    listLatestMine: listLatestMyFinancialTransactions,
    getById: getFinancialTransaction,
};

export default FinancialTransactionsService;
