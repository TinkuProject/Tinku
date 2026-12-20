import { Request, Response } from "express";
import { supabasePublic } from "../config/supabase-client.config";
import { BusinessesDAO } from "../dao/businesses.dao";
import { CategoriesDAO } from "../dao/categories.dao";
import { EventsDAO } from "../dao/events.dao";
import { MediaDAO } from "../dao/media.dao";
import { ProductsDAO } from "../dao/products.dao";
import { ReviewsDAO } from "../dao/reviews.dao";
import { TouristPlacesDAO } from "../dao/tourist-places.dao";
import { handleError } from "../utils/handleError";
import { z } from "zod";
import { AppError } from '../utils/AppError';
import { openingStatuses } from '../services/discovery-presentation.service';
import { DiscountsDAO } from '../dao/discounts.dao';
import { engagementSchema, recordEngagement } from '../services/engagement.service';

export class ExploreController {
  recordEngagement = async (req: Request,res: Response) => {
    try { await recordEngagement(engagementSchema.parse(req.body),req.user); res.sendStatus(204); }
    catch (error) { handleError(res,error); }
  };
  openingStatus = async (req: Request,res: Response) => {
    try {
      const type=z.enum(['business','tourist_place']).parse(req.query.entity_type);
      const id=z.coerce.number().int().positive().parse(req.query.entity_id);
      const entity=type==='business' ? await new BusinessesDAO(supabasePublic).findPublicById({id})
        : await new TouristPlacesDAO(supabasePublic).findPublicById({id});
      if(!entity) throw new AppError('Lugar no disponible',404);
      res.setHeader('Cache-Control','no-store');
      res.json((await openingStatuses(type,[id]))[id]);
    } catch(error) { handleError(res,error); }
  };
  getFeed = async (req: Request, res: Response): Promise<void> => {
    try {
      const limit = this.readBoundedNumber(req.query.limit, 20, 1, 100);
      const offset = this.readBoundedNumber(req.query.offset, 0, 0, 100000);
      const query = this.readText(req.query.q, 100);
      const tagId = z.coerce.number().int().positive().max(2147483647).optional().parse(req.query.tag_id);
      // An explicit tourism interest scopes the mixed feed to places.
      const type = tagId ? "tourist_place" : this.readType(req.query.type);
      const categoryId = this.readOptionalPositiveInt(req.query.category_id);
      const flag = z.enum(['true', 'false']).optional();
      const openNow = flag.parse(req.query.open_now) === 'true';
      const hasPromotion = flag.parse(req.query.has_promotion) === 'true';
      const personalized = flag.parse(req.query.personalized) === 'true';
      if (personalized && !req.user) throw new AppError('Inicia sesión para descubrir según tu actividad.', 401);
      if (personalized) res.setHeader('Cache-Control', 'private, no-store');
      const discoveryFilters = { openNow, ...(personalized ? { discoverUserId: req.user!.id } : {}) };
      const businessEnabled = this.includesType(type, 'business');
      const touristEnabled = this.includesType(type, 'tourist_place') && !hasPromotion;
      const eventEnabled = this.includesType(type, 'event') && !openNow && !hasPromotion && !personalized;
      const pageSize = limit + 1;
      const businessFilters = {
        ...discoveryFilters, hasPromotion,
        ...(query ? { query } : {}),
        ...(categoryId ? { categoryId } : {}),
        ...(type === "service" ? { businessType: "service" } : {}),
        ...(type === "business" ? { excludeBusinessType: "service" } : {}),
      };
      const eventFilters = { includePast: req.query.include_past === "true" };
      const commonFilters = {
        ...(query ? { query } : {}),
        ...(categoryId ? { categoryId } : {}),
      };
      const touristFilters = { ...commonFilters, ...discoveryFilters, ...(tagId ? { tagId } : {}) };

      const businessesDao = new BusinessesDAO(supabasePublic);
      const categoriesDao = new CategoriesDAO(supabasePublic);
      const eventsDao = new EventsDAO(supabasePublic);
      const touristPlacesDao = new TouristPlacesDAO(supabasePublic);
      const mediaDao = new MediaDAO(supabasePublic);
      const reviewsDao = new ReviewsDAO(supabasePublic);
      const productsDao = new ProductsDAO(supabasePublic);

      const [
        businessPage,
        categories,
        touristPlacePage,
        eventPage,
        businessTotal,
        touristPlaceTotal,
        eventTotal,
        touristTags,
      ] =
        await Promise.all([
          businessEnabled
            ? businessesDao.findActiveValidated(pageSize, offset, businessFilters)
            : Promise.resolve([]),
          categoriesDao.findAll(),
          touristEnabled
            ? touristPlacesDao.findPublic(pageSize, offset, touristFilters)
            : Promise.resolve([]),
          eventEnabled
            ? eventsDao.findAll(pageSize, offset, true, { ...commonFilters, ...eventFilters })
            : Promise.resolve([]),
          businessEnabled
            ? businessesDao.countActiveValidated(businessFilters)
            : Promise.resolve(0),
          touristEnabled
            ? touristPlacesDao.countPublic(touristFilters)
            : Promise.resolve(0),
          eventEnabled
            ? eventsDao.countAll(true, { ...commonFilters, ...eventFilters })
            : Promise.resolve(0),
          touristEnabled
            ? touristPlacesDao.discoveryTags(touristFilters)
            : Promise.resolve([]),
        ]);

      const hasMore = {
        businesses: businessPage.length > limit,
        tourist_places: touristPlacePage.length > limit,
        events: eventPage.length > limit,
      };
      const businesses = businessPage.slice(0, limit);
      const touristPlaces = touristPlacePage.slice(0, limit);
      const events = eventPage.slice(0, limit);

      const businessIds = businesses.map((business) => business.id);
      const touristPlaceIds = touristPlaces.map((place) => place.id);
      const eventIds = events.map((event) => event.id);

      const [
        businessMedia,
        touristPlaceMedia,
        eventMedia,
        businessReviews,
        businessProducts,
        touristPlaceTags,
      ] = await Promise.all([
        businessIds.length > 0
          ? mediaDao.getByEntities(businessIds.map(String), "business")
          : Promise.resolve({}),
        touristPlaceIds.length > 0
          ? mediaDao.getByEntities(touristPlaceIds.map(String), "tourist_place")
          : Promise.resolve({}),
        eventIds.length > 0
          ? mediaDao.getByEntities(eventIds.map(String), "event")
          : Promise.resolve({}),
        businessIds.length > 0
          ? reviewsDao.getByEntities("business", businessIds)
          : Promise.resolve({}),
        businessIds.length > 0
          ? productsDao.getByBusinesses(businessIds)
          : Promise.resolve({}),
        touristPlacesDao.tagsForPublicPlaces(touristPlaceIds),
      ]);

      const [businessHours, touristHours, promotions] = await Promise.all([
        openingStatuses('business', businessIds), openingStatuses('tourist_place', touristPlaceIds),
        businessIds.length ? new DiscountsDAO(supabasePublic).getByBusinessIds(businessIds, true) : Promise.resolve({}),
      ]);
      res.json({
        business_opening_status: businessHours, tourist_opening_status: touristHours,
        business_promotions: promotions,
        businesses,
        categories,
        tourist_places: touristPlaces,
        tourist_tags: touristTags,
        tourist_place_tags: touristPlaceTags,
        events,
        business_images: this.primaryImageMap(businessMedia),
        tourist_images: this.primaryImageMap(touristPlaceMedia),
        event_images: this.primaryImageMap(eventMedia),
        business_ratings: this.ratingMap(businessReviews),
        business_prices: this.averagePriceMap(businessProducts),
        pagination: {
          limit,
          offset,
          has_more: hasMore,
          has_more_any: Object.values(hasMore).some(Boolean),
          total: {
            businesses: businessTotal,
            tourist_places: touristPlaceTotal,
            events: eventTotal,
            all: businessTotal + touristPlaceTotal + eventTotal,
          },
        },
      });
    } catch (err) {
      return handleError(res, err);
    }
  };

  private readText(value: unknown, maxLength: number): string | undefined {
    if (typeof value !== "string") return undefined;
    const text = value.trim().slice(0, maxLength);
    return text || undefined;
  }

  private readType(value: unknown): string {
    const allowed = new Set(["all", "business", "service", "tourist_place", "event"]);
    return typeof value === "string" && allowed.has(value) ? value : "all";
  }

  private readOptionalPositiveInt(value: unknown): number | undefined {
    if (value === undefined) return undefined;
    const parsed = Number(value);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
  }

  private includesType(selected: string, candidate: string): boolean {
    if (selected === "all") return true;
    if (candidate === "business") {
      return selected === "business" || selected === "service";
    }
    return selected === candidate;
  }

  private readBoundedNumber(
    value: unknown,
    fallback: number,
    min: number,
    max: number
  ): number {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return fallback;
    return Math.min(Math.max(Math.trunc(parsed), min), max);
  }

  private primaryImageMap(mediaMap: Record<string, any[]>): Record<string, string | null> {
    const result: Record<string, string | null> = {};

    for (const [entityId, media] of Object.entries(mediaMap)) {
      if (media.length === 0) {
        result[entityId] = null;
        continue;
      }

      const primary = media.find((item) => item.is_primary) ?? media[0];
      result[entityId] = primary?.url ?? null;
    }

    return result;
  }

  private ratingMap(reviewMap: Record<number, any[]>): Record<string, number> {
    const result: Record<string, number> = {};

    for (const [entityId, reviews] of Object.entries(reviewMap)) {
      if (reviews.length === 0) continue;

      const total = reviews.reduce(
        (sum, review) => sum + Number(review.rating ?? 0),
        0
      );

      result[entityId] = Number((total / reviews.length).toFixed(1));
    }

    return result;
  }

  private averagePriceMap(productsMap: Record<number, any[]>): Record<string, number> {
    const result: Record<string, number> = {};

    for (const [businessId, products] of Object.entries(productsMap)) {
      if (products.length === 0) continue;

      const total = products.reduce(
        (sum, product) => sum + Number(product.price ?? 0),
        0
      );

      result[businessId] = total / products.length;
    }

    return result;
  }
}
