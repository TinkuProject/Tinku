import 'dart:convert';

import 'package:tinkuapp/config/config.dart';
import 'package:tinkuapp/models/business_model.dart';
import 'package:tinkuapp/models/category_model.dart';
import 'package:tinkuapp/models/event_model.dart';
import 'package:tinkuapp/models/tourist_place_model.dart';
import 'auth_service.dart';
import '../models/tourism_interest.dart';
import '../models/opening_status.dart';
import '../models/discount_model.dart';

class ExploreFeed {
  final List<BusinessModel> businesses;
  final List<CategoryModel> categories;
  final List<TouristPlaceModel> touristPlaces;
  final List<EventModel> events;
  final Map<int, String?> businessImages;
  final Map<int, String?> touristImages;
  final Map<int, String?> eventImages;
  final Map<int, double> businessRatings;
  final Map<int, double?> businessPrices;
  final bool hasMore;
  final int limit;
  final int offset;
  final int total;
  final List<TourismInterest> touristTags;
  final Map<int, List<TourismInterest>> touristPlaceTags;
  final Map<int, OpeningStatus> businessOpeningStatus;
  final Map<int, OpeningStatus> touristOpeningStatus;
  final Map<int, List<DiscountModel>> businessPromotions;

  const ExploreFeed({
    required this.businesses,
    required this.categories,
    required this.touristPlaces,
    required this.events,
    required this.businessImages,
    required this.touristImages,
    required this.eventImages,
    required this.businessRatings,
    required this.businessPrices,
    required this.hasMore,
    required this.limit,
    required this.offset,
    required this.total,
    this.touristTags = const [],
    this.touristPlaceTags = const {},
    this.businessOpeningStatus = const {},
    this.touristOpeningStatus = const {},
    this.businessPromotions = const {},
  });
}

class ExploreFeedService {
  ExploreFeedService(this.authService);

  final AuthService authService;
  final String baseUrl = Config.baseUrl;

  Future<OpeningStatus> openingStatus(String type, int id) async {
    final uri = Uri.parse(
      '$baseUrl/explore/opening-status',
    ).replace(queryParameters: {'entity_type': type, 'entity_id': '$id'});
    final response = await authService.client.get(uri);
    if (response.statusCode != 200) {
      throw ApiException(response.statusCode, response.body);
    }
    return OpeningStatus.fromJson(
      Map<String, dynamic>.from(jsonDecode(response.body)),
    );
  }

  Future<ExploreFeed> getFeed({
    int limit = 20,
    int offset = 0,
    String? query,
    String? type,
    int? categoryId,
    bool includePast = false,
    int? tagId,
    bool openNow = false,
    bool hasPromotion = false,
    bool personalized = false,
  }) async {
    final client = authService.client;
    final uri = Uri.parse('$baseUrl/explore/feed').replace(
      queryParameters: {
        'limit': '$limit',
        'offset': '$offset',
        if (includePast) 'include_past': 'true',
        if (query != null && query.trim().isNotEmpty) 'q': query.trim(),
        if (type != null && type.isNotEmpty) 'type': type,
        if (categoryId != null) 'category_id': '$categoryId',
        if (tagId != null) 'tag_id': '$tagId',
        if (openNow) 'open_now': 'true',
        if (hasPromotion) 'has_promotion': 'true',
        if (personalized) 'personalized': 'true',
      },
    );
    final token = personalized ? await authService.getValidAccessToken() : null;
    final response = await client.get(
      uri,
      headers: {if (token != null) 'Authorization': 'Bearer $token'},
    );

    if (response.statusCode != 200) {
      throw ApiException(response.statusCode, response.body);
    }

    final data = jsonDecode(response.body);

    if (data is! Map<String, dynamic>) {
      throw ApiException(response.statusCode, 'Formato inválido');
    }

    final pagination = data['pagination'] is Map
        ? Map<String, dynamic>.from(data['pagination'])
        : const <String, dynamic>{};

    return ExploreFeed(
      businesses: _list(data['businesses'], BusinessModel.fromJson),
      categories: _list(data['categories'], CategoryModel.fromJson),
      touristPlaces: _list(data['tourist_places'], TouristPlaceModel.fromJson),
      touristTags: _list(data['tourist_tags'], TourismInterest.fromJson),
      touristPlaceTags: data['tourist_place_tags'] is Map
          ? (data['tourist_place_tags'] as Map).map(
              (id, items) => MapEntry(
                int.parse(id.toString()),
                _list(items, TourismInterest.fromJson),
              ),
            )
          : {},
      events: _list(data['events'], EventModel.fromJson),
      businessOpeningStatus: _objectMap(
        data['business_opening_status'],
        OpeningStatus.fromJson,
      ),
      touristOpeningStatus: _objectMap(
        data['tourist_opening_status'],
        OpeningStatus.fromJson,
      ),
      businessPromotions: data['business_promotions'] is Map
          ? (data['business_promotions'] as Map).map(
              (id, items) => MapEntry(
                int.parse(id.toString()),
                _list(items, DiscountModel.fromJson),
              ),
            )
          : {},
      businessImages: _nullableStringMap(data['business_images']),
      touristImages: _nullableStringMap(data['tourist_images']),
      eventImages: _nullableStringMap(data['event_images']),
      businessRatings: _doubleMap(data['business_ratings']),
      businessPrices: _nullableDoubleMap(data['business_prices']),
      hasMore: pagination['has_more_any'] == true,
      limit: (pagination['limit'] as num?)?.toInt() ?? limit,
      offset: (pagination['offset'] as num?)?.toInt() ?? offset,
      total: pagination['total'] is Map
          ? ((pagination['total'] as Map)['all'] as num?)?.toInt() ?? 0
          : 0,
    );
  }

  List<T> _list<T>(dynamic value, T Function(Map<String, dynamic>) parser) {
    if (value is! List) return [];

    return value
        .map<T>((item) => parser(Map<String, dynamic>.from(item)))
        .toList();
  }

  Map<int, T> _objectMap<T>(
    dynamic value,
    T Function(Map<String, dynamic>) parser,
  ) {
    if (value is! Map) return {};
    return value.map(
      (id, item) => MapEntry(
        int.parse(id.toString()),
        parser(Map<String, dynamic>.from(item)),
      ),
    );
  }

  Map<int, String?> _nullableStringMap(dynamic value) {
    if (value is! Map<String, dynamic>) return {};

    return value.map((key, item) => MapEntry(int.parse(key), item?.toString()));
  }

  Map<int, double> _doubleMap(dynamic value) {
    if (value is! Map<String, dynamic>) return {};

    return value.map(
      (key, item) => MapEntry(int.parse(key), (item as num).toDouble()),
    );
  }

  Map<int, double?> _nullableDoubleMap(dynamic value) {
    if (value is! Map<String, dynamic>) return {};

    return value.map(
      (key, item) => MapEntry(
        int.parse(key),
        item == null ? null : (item as num).toDouble(),
      ),
    );
  }
}
