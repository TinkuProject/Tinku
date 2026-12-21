class BusinessAnalyticsModel {
  final String name;
  final Map<String, dynamic> period;
  final Map<String, int> totals;
  final Map<String, dynamic> comparison;
  final List<Map<String, dynamic>> daily;

  BusinessAnalyticsModel.fromJson(Map<String, dynamic> json)
    : name = json['business']['name'] as String,
      period = Map<String, dynamic>.from(json['period']),
      totals = Map<String, dynamic>.from(
        json['totals'],
      ).map((key, value) => MapEntry(key, (value as num).toInt())),
      comparison = Map<String, dynamic>.from(json['comparison']),
      daily = (json['daily'] as List)
          .map((row) => Map<String, dynamic>.from(row))
          .toList();
}
