import 'package:flutter/material.dart';
import '../guides/guide_widgets.dart';

import '../../models/business_model.dart';
import '../../models/tourist_place_model.dart';
import '../../models/event_model.dart';
import '../../models/tourism_interest.dart';
import '../../models/opening_status.dart';
import '../../models/discount_model.dart';
import '../business/engagement_impression.dart';

import '../business/business_card_compact.dart';
import '../tourist_places/tourist_place_card_compact.dart';
import '../events/event_card_compact.dart';

class ExploreResultsSection extends StatelessWidget {
  final List<BusinessModel> businesses;
  final List<TouristPlaceModel> touristPlaces;
  final List<EventModel> events;

  final String? Function(int) getBusinessImage;
  final String? Function(int) getTouristImage;
  final String? Function(int) getEventImage;

  final String Function(int) getCategory;

  final double? Function(int) getRating;
  final double? Function(int) getPrice;

  final void Function(BusinessModel) onBusinessTap;
  final void Function(TouristPlaceModel) onTouristTap;
  final void Function(EventModel) onEventTap;
  final List<TourismInterest> Function(int)? getTouristTags;
  final ValueChanged<TourismInterest>? onTouristTagTap;
  final OpeningStatus? Function(int)? getBusinessStatus;
  final OpeningStatus? Function(int)? getTouristStatus;
  final List<DiscountModel> Function(int)? getPromotions;
  final bool personalized;

  const ExploreResultsSection({
    super.key,
    required this.businesses,
    required this.touristPlaces,
    required this.events,
    required this.getBusinessImage,
    required this.getTouristImage,
    required this.getEventImage,
    required this.getCategory,
    required this.getRating,
    required this.getPrice,
    required this.onBusinessTap,
    required this.onTouristTap,
    required this.onEventTap,
    this.getTouristTags,
    this.onTouristTagTap,
    this.getBusinessStatus,
    this.getTouristStatus,
    this.getPromotions,
    this.personalized = false,
  });

  @override
  Widget build(BuildContext context) {
    final cards = <Widget>[];
    void add(Widget card) {
      cards.add(
        cards.isEmpty ? GuideTarget(id: 'explore.results', child: card) : card,
      );
    }

    for (final b in businesses) {
      add(
        EngagementImpression(
          businessId: b.id,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              BusinessCardCompact(
                business: b,
                imageUrl: getBusinessImage(b.id),
                rating: getRating(b.id),
                price: getPrice(b.id),
                category: getCategory(b.categoryId),
                onTap: () => onBusinessTap(b),
              ),
              _discoveryInfo(
                getBusinessStatus?.call(b.id),
                getPromotions?.call(b.id) ?? [],
              ),
            ],
          ),
        ),
      );
    }
    for (final p in touristPlaces) {
      final tags = getTouristTags?.call(p.id) ?? <TourismInterest>[];
      add(
        Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            TouristPlaceCardCompact(
              place: p,
              imageUrl: getTouristImage(p.id),
              onTap: () => onTouristTap(p),
            ),
            _discoveryInfo(getTouristStatus?.call(p.id), []),
            if (tags.isNotEmpty)
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 0, 20, 8),
                child: Wrap(
                  spacing: 6,
                  runSpacing: 4,
                  children: tags
                      .take(3)
                      .map(
                        (tag) => ActionChip(
                          tooltip: 'Ver lugares con ${tag.label}',
                          label: ConstrainedBox(
                            constraints: const BoxConstraints(maxWidth: 220),
                            child: Text(
                              tag.label,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                          onPressed: onTouristTagTap == null
                              ? null
                              : () => onTouristTagTap!(tag),
                        ),
                      )
                      .toList(),
                ),
              ),
          ],
        ),
      );
    }
    for (final e in events) {
      add(
        EventCardCompact(
          event: e,
          imageUrl: getEventImage(e.id),
          onTap: () => onEventTap(e),
        ),
      );
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (businesses.isNotEmpty)
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
            child: Text(
              personalized
                  ? 'Nuevas opciones según tus categorías; luego valoración y cantidad de reseñas.'
                  : 'Negocios ordenados por valoración y cantidad de reseñas.',
              style: const TextStyle(fontSize: 12, color: Color(0xFF475569)),
            ),
          ),
        ...cards,
      ],
    );
  }

  Widget _discoveryInfo(OpeningStatus? status, List<DiscountModel> promotions) {
    final now = DateTime.now();
    final active =
        promotions
            .where((p) => !p.startDate.isAfter(now) && p.endDate.isAfter(now))
            .toList()
          ..sort((a, b) => a.endDate.compareTo(b.endDate));
    if (status == null && active.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 0, 20, 6),
      child: Wrap(
        spacing: 8,
        runSpacing: 4,
        children: [
          if (status != null)
            Text(
              status.label,
              style: const TextStyle(fontSize: 12, color: Color(0xFF475569)),
            ),
          for (final promo in active.take(2))
            Text(
              'Promoción: ${promo.discountPercent.toStringAsFixed(promo.discountPercent % 1 == 0 ? 0 : 2)}%${promo.endDate.difference(now).inHours < 24 ? ' · finaliza pronto' : ''} · ver condiciones en la ficha',
              style: const TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                color: Color(0xFF075985),
              ),
            ),
        ],
      ),
    );
  }
}
