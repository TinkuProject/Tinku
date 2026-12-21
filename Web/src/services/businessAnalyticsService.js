export async function getBusinessAnalytics(apiFetch, businessId, days, signal) {
  const response = await apiFetch(`/businesses/${businessId}/analytics?days=${days}`, {
    method: 'GET', cache: 'no-store', signal,
  });
  if (!response.ok) {
    throw new Error(response.status === 403 || response.status === 401
      ? 'Tu cuenta no tiene acceso a las estadísticas de este negocio.'
      : 'No pudimos cargar las estadísticas. Volvé a intentar.');
  }
  return response.json();
}
