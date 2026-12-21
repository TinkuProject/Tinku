import 'package:flutter/foundation.dart';
import '../../models/analytics_policy.dart';
import '../../models/business_analytics_model.dart';
import '../../services/business_analytics_service.dart';

class BusinessAnalyticsController extends ChangeNotifier {
  final BusinessAnalyticsService service;
  final int businessId;
  BusinessAnalyticsController(this.service, this.businessId);

  int days = AnalyticsPolicy.defaultPeriod;
  bool loading = false;
  String? error;
  BusinessAnalyticsModel? report;
  int _request = 0;
  bool _disposed = false;

  Future<void> load({int? period}) async {
    if (_disposed) return;
    if (period != null) days = period;
    final request = ++_request;
    loading = true;
    error = null;
    report = null;
    notifyListeners();
    try {
      final result = await service.get(businessId, days);
      if (!_disposed && request == _request) report = result;
    } catch (_) {
      if (!_disposed && request == _request) {
        error =
            'No pudimos cargar las estadísticas. Verificá tu sesión y volvé a intentar.';
      }
    } finally {
      if (!_disposed && request == _request) {
        loading = false;
        notifyListeners();
      }
    }
  }

  @override
  void dispose() {
    _disposed = true;
    super.dispose();
  }
}
