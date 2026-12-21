import { Request, Response } from 'express';
import { assertUser } from '../helper/role.helper';
import { businessAnalyticsParams, businessAnalyticsQuery } from '../validation/business-analytics.validation';
import { getBusinessAnalytics } from '../services/business-analytics.service';
import { handleError } from '../utils/handleError';

export async function businessAnalytics(req: Request, res: Response) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    assertUser(req.user);
    const { id } = businessAnalyticsParams.parse(req.params);
    const { days } = businessAnalyticsQuery.parse(req.query);
    res.json(await getBusinessAnalytics(id, days, req.user));
  } catch (error) {
    handleError(res, error, req);
  }
}
