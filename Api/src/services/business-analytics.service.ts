import { withTransaction } from '../config/database.config';
import { BusinessAnalyticsDAO } from '../dao/business-analytics.dao';
import { Actor, isPrivileged } from '../helper/role.helper';
import { AppError } from '../utils/AppError';
import { ANALYTICS_POLICY } from '../generated/analytics-policy';

type Metric = keyof typeof ANALYTICS_POLICY.metrics;
type Counts = Record<Metric, number>;
const emptyCounts = (): Counts => Object.fromEntries(
  Object.keys(ANALYTICS_POLICY.metrics).map(key => [key, 0]),
) as Counts;

export async function getBusinessAnalytics(businessId: number, days: number, actor: Actor) {
  return withTransaction(async () => {
    const dao = new BusinessAnalyticsDAO();
    // Keep ownership stable until the report has been assembled.
    const business = await dao.getBusinessForReport(businessId);
    if (!business) throw new AppError('Business not found', 404);
    if (!isPrivileged(actor.role) && business.owner_id !== actor.id) {
      throw new AppError('Forbidden', 403);
    }
    const rows = await dao.getDaily(businessId, days);
    const totals = emptyCounts();
    const previous = emptyCounts();
    const daily: Array<Counts & { day: string }> = [];
    for (const row of rows) {
      const counts = emptyCounts();
      for (const action of ANALYTICS_POLICY.actions) counts[action] = Number(row.counts[action] ?? 0);
      counts.views = Number(row.views);
      counts.delivered_orders = Number(row.delivered_orders);
      counts.unclassified_views = Math.max(0, counts.views - counts.detail_open - counts.product_open);
      const target = row.current_period ? totals : previous;
      for (const key of Object.keys(target) as Metric[]) target[key] += counts[key];
      if (row.current_period) daily.push({ day: row.day, ...counts });
    }
    const comparison = Object.fromEntries((Object.keys(totals) as Metric[]).map(key => [key, {
      difference: totals[key] - previous[key],
      percent: previous[key] === 0 ? null : Math.round((totals[key] - previous[key]) / previous[key] * 1000) / 10,
    }]));
    const first = daily[0];
    const last = daily[daily.length - 1];
    if (!first || !last) throw new AppError('Analytics calendar unavailable', 500);
    return {
      business: { id: business.id, name: business.name },
      period: { days, timezone: 'UTC', start: first.day, end: last.day,
        previous_start: rows[0].day, previous_end: rows[days - 1].day,
        breakdown_since: rows[0].breakdown_since },
      totals, previous_totals: previous, comparison, daily,
    };
  });
}
