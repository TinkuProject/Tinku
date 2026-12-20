class OpeningStatus {
  final String state;
  final DateTime? closesAt;
  final DateTime? nextOpenAt;
  const OpeningStatus({required this.state, this.closesAt, this.nextOpenAt});
  factory OpeningStatus.fromJson(Map<String, dynamic> json) => OpeningStatus(
    state: json['state']?.toString() ?? 'unknown',
    closesAt: DateTime.tryParse(json['closes_at']?.toString() ?? ''),
    nextOpenAt: DateTime.tryParse(json['next_open_at']?.toString() ?? ''),
  );
  static String time(DateTime date) {
    final local = date.toUtc().subtract(const Duration(hours: 4));
    return '${local.hour.toString().padLeft(2, '0')}:${local.minute.toString().padLeft(2, '0')}';
  }

  String get label {
    if (state == 'unknown_today') return 'Horario de hoy no informado';
    if (state == 'open' || state == 'closes_soon') {
      final at = closesAt == null ? '' : ' · cierra ${time(closesAt!)}';
      return '${state == 'closes_soon' ? 'Cierra pronto' : 'Abierto ahora'}$at';
    }
    if (state == 'closed') {
      final next = nextOpenAt;
      if (next == null) return 'Cerrado';
      const days = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];
      final local = next.toUtc().subtract(const Duration(hours: 4));
      return 'Cerrado · abre ${days[local.weekday - 1]} ${time(next)}';
    }
    return 'Horario no informado';
  }
}
