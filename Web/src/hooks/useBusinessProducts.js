'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import BusinessService from '@/services/businessService';

function normalizeProductMedia(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return value;
}

export default function useBusinessProducts(businessId) {
  const normalizedBusinessId = useMemo(() => {
    const id = Number(businessId);
    return Number.isInteger(id) && id > 0 ? id : null;
  }, [businessId]);

  const [products, setProducts] = useState([]);
  const [productMedia, setProductMedia] = useState({});
  const [loading, setLoading] = useState(Boolean(normalizedBusinessId));
  const [error, setError] = useState('');
  const [reloadVersion, setReloadVersion] = useState(0);

  const reload = useCallback(() => {
    setReloadVersion((version) => version + 1);
  }, []);

  useEffect(() => {
    if (!normalizedBusinessId) {
      setProducts([]);
      setProductMedia({});
      setError('No se pudo identificar el negocio.');
      setLoading(false);
      return undefined;
    }

    const controller = new AbortController();

    setLoading(true);
    setError('');

    BusinessService.getDetail(normalizedBusinessId, {
      signal: controller.signal,
    })
      .then((detail) => {
        if (controller.signal.aborted) return;
        setProducts(Array.isArray(detail?.products) ? detail.products : []);
        setProductMedia(normalizeProductMedia(detail?.product_media));
      })
      .catch((requestError) => {
        if (requestError?.name === 'AbortError' || controller.signal.aborted) {
          return;
        }

        console.error(
          'No se pudieron cargar los productos del negocio',
          requestError
        );
        setProducts([]);
        setProductMedia({});
        setError(
          requestError?.message || 'No se pudieron cargar los productos.'
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [normalizedBusinessId, reloadVersion]);

  return {
    products,
    productMedia,
    loading,
    error,
    reload,
  };
}
