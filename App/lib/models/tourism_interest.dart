class TourismInterest {
  final int id;
  final String name;
  final int placeCount;

  const TourismInterest({
    required this.id,
    required this.name,
    this.placeCount = 0,
  });

  factory TourismInterest.fromJson(Map<String, dynamic> json) =>
      TourismInterest(
        id: (json['id'] as num).toInt(),
        name: json['name'] as String,
        placeCount: (json['place_count'] as num?)?.toInt() ?? 0,
      );

  String get label => '#${name.trim().replaceFirst(RegExp(r'^#+'), '').trim()}';
}
