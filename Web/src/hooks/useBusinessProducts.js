'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import ProductService from '@/services/productService';
import mediaService from '@/services/mediaService';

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

    ProductService.listByBusiness(normalizedBusinessId, {
      signal: controller.signal,
    })
      .then(async (businessProducts) => {
        if (controller.signal.aborted) return;

        setProducts(businessProducts);

        const productIds = businessProducts
          .map((product) => Number(product?.id))
          .filter((id) => Number.isInteger(id) && id > 0);

        if (productIds.length === 0) {
          setProductMedia({});
          return;
        }

        try {
          const media = await mediaService.getByEntities(
            'product',
            productIds,
            { signal: controller.signal }
          );

          if (!controller.signal.aborted) {
            setProductMedia(
              media && typeof media === 'object' && !Array.isArray(media)
                ? media
                : {}
            );
          }
        } catch (mediaError) {
          if (mediaError?.name !== 'AbortError' && !controller.signal.aborted) {
            console.warn(
              'No se pudieron cargar las imágenes de los productos',
              mediaError
            );
            setProductMedia({});
          }
        }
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
          requestError?.status >= 500
            ? 'No se pudieron consultar los productos en este momento.'
            : requestError?.message || 'No se pudieron cargar los productos.'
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
