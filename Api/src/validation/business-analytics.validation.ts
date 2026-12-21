import { z } from 'zod';
import { ANALYTICS_POLICY } from '../generated/analytics-policy';

export const businessAnalyticsParams = z.object({
  id: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});
export const businessAnalyticsQuery = z.object({
  days: z.coerce.number().int().refine(
    n => (ANALYTICS_POLICY.periods as readonly number[]).includes(n),
    'Unsupported analytics period',
  ).default(ANALYTICS_POLICY.defaultPeriod),
});
