import { supabasePublic } from '../config/supabase-client.config';
import { BusinessesDAO } from '../dao/businesses.dao';
import { EventsDAO } from '../dao/events.dao';
import { TouristPlacesDAO } from '../dao/tourist-places.dao';
import { MarketplaceDAO } from '../dao/marketplace.dao';
import { MediaDAO } from '../dao/media.dao';
import { PUBLIC_LINKS } from '../generated/public-links';

const pick = (row: Record<string, any>, keys: string[]) => Object.fromEntries(keys.map(key => [key, row[key]]));
type PublicLinkType = keyof typeof PUBLIC_LINKS.entities;

export class PublicLinksService {
  async getProfile(type: PublicLinkType, id: number) {
    let row: Record<string, any> | null;
    let data: Record<string, any>;
    let mediaType: 'business' | 'event' | 'tourist_place' | 'product';
    const common = ['id', 'name', 'description', 'address', 'category_id', 'location', 'status', 'created_at', 'updated_at'];
    if (type === 'business') {
      row = await new BusinessesDAO(supabasePublic).findPublicById({ id });
      data = row ? pick(row, [...common, 'owner_id', 'business_type', 'phone', 'email', 'website', 'validated']) : {};
      mediaType = 'business';
    } else if (type === 'event') {
      row = await new EventsDAO(supabasePublic).findPublicById({ id });
      data = row ? pick(row, [...common, 'business_id', 'creator_id', 'start_date', 'end_date', 'capacity', 'attendees_count', 'tinku_price']) : {};
      mediaType = 'event';
    } else if (type === 'place') {
      row = await new TouristPlacesDAO(supabasePublic).findPublicById({ id });
      data = row ? pick(row, common) : {};
      mediaType = 'tourist_place';
    } else {
      row = await new MarketplaceDAO().findPublicPublicationById(id);
      data = row ? pick(row, ['id', 'product_id', 'business_id', 'product_name', 'product_description', 'product_image_url', 'product_volume_tier', 'warehouse_delivery_reward_tinkus', 'business_name', 'business_address', 'business_owner_id', 'published_stock', 'status', 'payment_mode', 'display_unit_tinku_price', 'unit_tinku_price', 'marketplace_service_fee_rate', 'category_id', 'created_at']) : {};
      mediaType = 'product';
    }
    if (!row) {
      return null;
    }
    const media = await new MediaDAO(supabasePublic).getByEntity(type === 'product' ? row.product_id : id, mediaType);
    const images = media.filter(item => item.type === 'image')
      .sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || Number(a.display_order ?? 0) - Number(b.display_order ?? 0))
      .map(item => item.url).filter(url => /^https:\/\//i.test(url)).slice(0, 12);
    if (type === 'product') data.product_image_url = images[0] ?? null;
    return { type, id, data, images, title: row.name ?? row.product_name,
      description: row.description ?? row.product_description ?? '',
      address: row.address ?? row.business_address ?? '',
      url: `${PUBLIC_LINKS.webOrigin}/${PUBLIC_LINKS.pathPrefix}/${type}/${id}` };
  }
}
